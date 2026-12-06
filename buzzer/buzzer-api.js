// Game-show buzzer — shared client for the player, host and screen pages:
// calls to the buzz_* database functions, live updates, the server clock, and helpers.
// Every function returns a JSON object: { ok: true, ... } or { ok: false, error: "<code>" }.
(function () {
  const CFG = window.BUZZER_CONFIG || {};

  const ERRORS = {
    not_found: "There's no game with that code. Check the code and try again.",
    name_required: "Type your name first.",
    pick_team: "Pick a team first.",
    wait_to_switch: "You can switch teams between questions.",
    full: "This game is full.",
    not_player: "This device isn't in the game any more. Join again.",
    unauthorized: "This device isn't the host of that game.",
    busy: "Too many games were started in the last hour. Try again in a few minutes.",
    answering: "Someone is answering. Mark it Correct or Wrong first.",
    not_open: "The buzzers aren't open.",
    nobody_answering: "Nobody has buzzed in.",
    stale: "That was already handled, maybe on your other device.",
    already_done: "This question is already over.",
    nothing_to_undo: "Nothing to undo.",
    no_such_team: "That team no longer exists.",
    no_such_player: "That player is no longer in the game.",
    too_many_teams: "A game can have at most 12 teams.",
    solo_game: "In a solo game every player is their own team.",
    bad_value: "That isn't a number.",
    unknown_action: "Unknown action.",
    network: "Can't reach the server. Check the Wi-Fi or data connection."
  };

  function errorText(r) {
    if (!r) return ERRORS.network;
    if (ERRORS[r.error]) return ERRORS[r.error];
    if (r.error && r.error.startsWith("http_")) return `Server error (${r.error.slice(5)})${r.detail ? ": " + r.detail : ""}`;
    return r.error || "Something went wrong.";
  }

  // ------------------------------------------------------------ server clock
  // Countdowns are drawn against the database clock, not the device's own clock,
  // so every phone and screen shows the same seconds. Each reply carries the
  // server time; the sample with the shortest round trip is the most accurate.
  let clock = { offset: 0, rtt: Infinity, at: 0 };
  function noteClock(serverNow, t0, t1) {
    if (typeof serverNow !== "number") return;
    const rtt = t1 - t0;
    if (rtt <= clock.rtt || t1 - clock.at > 60000) clock = { offset: serverNow - (t0 + t1) / 2, rtt, at: t1 };
  }
  const serverNow = () => Date.now() + clock.offset;

  // ------------------------------------------------------------ RPC
  async function rpc(fn, args) {
    const t0 = Date.now();
    let res;
    try {
      res = await fetch(`${CFG.SUPABASE_URL}/rest/v1/rpc/${fn}`, {
        method: "POST",
        cache: "no-store",
        headers: {
          "Content-Type": "application/json",
          "Accept": "application/json",
          "apikey": CFG.SUPABASE_KEY,
          "Authorization": "Bearer " + CFG.SUPABASE_KEY
        },
        body: JSON.stringify(args || {})
      });
    } catch (e) {
      return { ok: false, error: "network", detail: String(e) };
    }
    const t1 = Date.now();
    let body = null;
    try { body = await res.json(); } catch (_) { /* fall through */ }
    if (!res.ok) return { ok: false, error: "http_" + res.status, detail: body && (body.message || body.hint) };
    if (!body || typeof body !== "object") return { ok: false, error: "bad_response" };
    const st = body.state || (body.game ? body : null);
    if (st) noteClock(st.server_now, t0, t1);
    return body;
  }

  const api = {
    create: (title, teams, settings) => rpc("buzz_create", { p_title: title, p_teams: teams || [], p_settings: settings || {} }),
    state: (code, token) => rpc("buzz_state", { p_code: code, p_token: token || null }),
    join: (code, name, teamId, token) => rpc("buzz_join", { p_code: code, p_name: name, p_team_id: teamId || null, p_token: token || null }),
    press: (code, token) => rpc("buzz_press", { p_code: code, p_token: token }),
    host: (code, token, action, args) => rpc("buzz_host", { p_code: code, p_token: token, p_action: action, p_args: args || {} })
  };

  // ------------------------------------------------------------ live updates
  let sb = null;
  function client() {
    if (!sb && window.supabase && window.supabase.createClient) {
      sb = window.supabase.createClient(CFG.SUPABASE_URL, CFG.SUPABASE_KEY, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false }
      });
    }
    return sb;
  }

  // Keep one game's state current: the live broadcast first, polling as a backup.
  // getToken() returns the host or player token (or null for a viewer).
  // onState(state) is called with every newer state;
  // onStatus("live" | "polling" | "error" | "ended", detail).
  function watch(code, getToken, onState, onStatus) {
    let version = -1, live = false, timer = null, inflight = false, again = false, stopped = false, channel = null;
    const c = client();

    function apply(st) {
      if (stopped || !st || !st.game) return;
      if (st.game.version < version) return;
      version = st.game.version;
      onState(st);
    }
    async function refresh() {
      if (inflight) { again = true; return; }
      inflight = true;
      const r = await api.state(code, getToken ? getToken() : null);
      inflight = false;
      if (stopped) return;
      if (r.ok) apply(r);
      else if (r.error === "not_found") ended();
      else if (onStatus) onStatus("error", r);
      if (again) { again = false; refresh(); }
    }
    function schedule() {
      clearTimeout(timer);
      if (stopped) return;
      const secs = live ? (CFG.POLL_LIVE_SECONDS || 15) : (CFG.POLL_OFFLINE_SECONDS || 2);
      timer = setTimeout(async () => { await refresh(); schedule(); }, secs * 1000);
    }
    // The host ended the game (or it expired): stop and tell the page once.
    function ended() {
      if (stopped) return;
      stopped = true;
      clearTimeout(timer);
      if (channel && c) c.removeChannel(channel);
      if (onStatus) onStatus("ended");
    }
    if (c) {
      channel = c.channel("buzzer:" + code, { config: { broadcast: { self: false }, private: false } })
        .on("broadcast", { event: "state" }, (msg) => apply(msg && msg.payload))
        .on("broadcast", { event: "ended" }, ended)
        .subscribe((status) => {
          const was = live;
          live = status === "SUBSCRIBED";
          if (onStatus) onStatus(live ? "live" : "polling");
          if (live && !was) refresh();   // pick up anything missed while connecting
          schedule();
        });
    }
    document.addEventListener("visibilitychange", () => { if (!document.hidden) refresh(); });
    window.addEventListener("online", refresh);
    refresh();
    schedule();
    return {
      refresh, apply,
      isLive: () => live,
      stop() { stopped = true; clearTimeout(timer); if (channel && c) c.removeChannel(channel); }
    };
  }

  // ------------------------------------------------------------ reading a state
  function derive(st, myId) {
    const g = st.game, s = g.settings;
    const teams = new Map(st.teams.map((t) => [t.id, t]));
    const players = new Map(st.players.map((p) => [p.id, p]));
    const lockedTeams = new Set(), lockedPlayers = new Set();
    st.buzzes.forEach((b) => {
      if (b.result !== "wrong") return;
      if (s.lockout === "player") lockedPlayers.add(b.player_id);
      else if (b.team_id) lockedTeams.add(b.team_id);
    });
    const now = serverNow();
    const me = myId ? players.get(myId) || null : null;
    return {
      g, s, teams, players, now, me,
      myTeam: me && me.team_id ? teams.get(me.team_id) || null : null,
      buzzes: st.buzzes,
      attemptBuzzes: st.buzzes.filter((b) => b.attempt === g.attempt),
      floor: st.buzzes.find((b) => b.id === g.floor_buzz_id) || null,
      correct: st.buzzes.find((b) => b.result === "correct") || null,
      lockedTeams, lockedPlayers,
      isLocked: (playerId, teamId) => (s.lockout === "player" ? lockedPlayers.has(playerId) : lockedTeams.has(teamId)),
      buzzExpired: g.phase === "open" && !!g.buzz_deadline && now > g.buzz_deadline,
      answerExpired: g.phase === "answering" && !!g.answer_deadline && now > g.answer_deadline
    };
  }

  // Whole seconds left before a deadline (server clock), or null without one.
  function secsLeft(deadline) {
    if (!deadline) return null;
    return Math.max(0, Math.ceil((deadline - serverNow()) / 1000));
  }

  // "0.42 s" for the first buzz of an attempt, "+0.14 s" for the ones after it.
  function gapText(ms, firstMs, isFirst) {
    if (ms == null) return "";
    if (isFirst) return (ms / 1000).toFixed(2) + " s";
    return "+" + (Math.max(0, ms - firstMs) / 1000).toFixed(2) + " s";
  }

  // 1 -> "1st", 2 -> "2nd", 3 -> "3rd", 11 -> "11th", 22 -> "22nd"
  function ordinal(n) {
    const t = n % 100;
    if (t >= 11 && t <= 13) return n + "th";
    return n + ({ 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th");
  }

  // ------------------------------------------------------------ helpers
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  }

  // Black or white text, whichever reads better on a team color.
  function inkFor(hex) {
    const n = parseInt(String(hex || "#888888").slice(1), 16);
    const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
    const L = 0.2126 * lin((n >> 16) & 255) + 0.7152 * lin((n >> 8) & 255) + 0.0722 * lin(n & 255);
    return (1.05 / (L + 0.05)) >= ((L + 0.05) / 0.05) ? "#ffffff" : "#111111";
  }

  const PALETTE = ["#d6372b", "#2a78d6", "#1a9e6e", "#e0a100", "#8e5bd6", "#e8668f",
                   "#0f9fb0", "#e86a1f", "#5c7a29", "#6b6b6b", "#b5469b", "#3346a8"];

  function cleanCode(s) { return String(s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 4); }

  // The player page's address, whatever host the site is served from.
  function joinBase() {
    const i = location.pathname.indexOf("/buzzer/");
    return location.origin + (i >= 0 ? location.pathname.slice(0, i) : "") + "/buzzer/";
  }
  const joinUrl = (code) => joinBase() + "?g=" + encodeURIComponent(code);
  const joinDisplay = () => joinBase().replace(/^https?:\/\//, "").replace(/\/$/, "");

  function qrSvg(text) {
    if (typeof window.qrcode !== "function") return "";
    const qr = window.qrcode(0, "M");
    qr.addData(text);
    qr.make();
    const n = qr.getModuleCount(), m = 2, size = n + 2 * m;
    let d = "";
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (qr.isDark(r, c)) d += `M${c + m} ${r + m}h1v1h-1z`;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges" role="img" aria-label="QR code for ${esc(text)}"><rect width="${size}" height="${size}" fill="#fff"/><path d="${d}" fill="#000"/></svg>`;
  }

  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* private mode */ } },
    del(k) { try { localStorage.removeItem(k); } catch (_) { /* private mode */ } }
  };

  // Light / dark: follows the device unless the person picks one (remembered on this device).
  function initTheme(button) {
    const saved = store.get("buzzer.theme");
    if (saved === "light" || saved === "dark") document.documentElement.dataset.theme = saved;
    if (!button) return;
    const current = () => document.documentElement.dataset.theme ||
      (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
    const label = () => { button.textContent = current() === "dark" ? "Light mode" : "Dark mode"; };
    label();
    button.addEventListener("click", () => {
      const next = current() === "dark" ? "light" : "dark";
      document.documentElement.dataset.theme = next;
      store.set("buzzer.theme", next);
      label();
    });
  }

  // ------------------------------------------------------------ sounds
  // Browsers play sound only after a tap or click on the page; unlockAudio() is
  // called from the first one.
  let actx = null;
  function unlockAudio() {
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      if (actx.state === "suspended") actx.resume();
    } catch (_) { actx = null; }
    return !!actx;
  }
  function tone(freq, ms, type, vol, delay) {
    if (!actx || actx.state !== "running") return;
    const t = actx.currentTime + (delay || 0);
    const o = actx.createOscillator(), gain = actx.createGain();
    o.type = type || "square";
    o.frequency.value = freq;
    gain.gain.setValueAtTime(vol || 0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + ms / 1000);
    o.connect(gain).connect(actx.destination);
    o.start(t);
    o.stop(t + ms / 1000 + 0.02);
  }
  const sounds = {
    buzz() { tone(880, 110, "square", 0.12); tone(1320, 170, "square", 0.12, 0.11); },
    open() { tone(1046, 90, "sine", 0.18); },
    right() { tone(660, 110, "sine", 0.22); tone(880, 110, "sine", 0.22, 0.11); tone(1175, 220, "sine", 0.22, 0.22); },
    wrong() { tone(196, 380, "sawtooth", 0.1); },
    timeup() { tone(440, 180, "triangle", 0.22); tone(330, 380, "triangle", 0.22, 0.2); }
  };

  window.Buzzer = {
    api, watch, derive, serverNow, secsLeft, gapText, ordinal, errorText,
    esc, inkFor, PALETTE, cleanCode, joinUrl, joinDisplay, qrSvg, store, initTheme,
    unlockAudio, sounds
  };
})();
