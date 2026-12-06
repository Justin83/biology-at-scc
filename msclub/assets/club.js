/* Math & Science Club: configuration, API client and date helpers.
   Shared by the club home page, the food sign-up page and the officer tools.

   The Supabase URL and "publishable" key are public by design: the key only reaches the
   public.club_* functions in msclub/sql/001_club.sql. Officer actions check the
   officer code inside the database. No secrets here. */
(function () {
  "use strict";

  var CONFIG = {
    // ON since 2026-11-05 (migration club_v1 applied with Justin's approval). When
    // false, or when the database cannot be reached, the pages show the printed Fall
    // 2026 schedule from data/events.json and food sign-up is unavailable.
    enabled: true,
    supabaseUrl: "https://efxymeviokaocosmpqwf.supabase.co",
    supabaseKey: "sb_publishable_xoPXCFR7FN5X6as1E1tYAg_bmSpYMHE",
    homeUrl: "https://biologyatscc.com/msclub/"
  };

  // Local testing only: ?api=http://127.0.0.1:8789 (loopback addresses only) points the
  // pages at tools/msclub/local-api.mjs. ?api=off clears it.
  var localApi = null;
  try {
    var q = new URLSearchParams(location.search).get("api");
    if (q === "off") sessionStorage.removeItem("club-local-api");
    var cand = (q && q !== "off") ? q : sessionStorage.getItem("club-local-api");
    if (cand) {
      var u = new URL(cand);
      if ((u.hostname === "127.0.0.1" || u.hostname === "localhost") && (u.protocol === "http:" || u.protocol === "https:")) {
        localApi = u.origin;
        sessionStorage.setItem("club-local-api", localApi);
      }
    }
  } catch (e) { /* storage blocked or bad URL */ }

  var KINDS = {
    meeting: "Club meeting", social: "Social", astronomy: "Astronomy", "campus-tour": "Campus tour",
    conference: "Conference", event: "Event", graduation: "Graduation"
  };
  // What people sign up for at an event (events.signup_kind). New kinds go here.
  var SIGNUP = {
    food: { button: "Sign up to bring food", list: "Who's bringing what", form: "Add what you're bringing", slots: "Category",
            item: true, unit: "needed", none: "Food or drink", done: "You're signed up to bring {item}. Thanks! Bringing something else too? Add it the same way.", label: "Bring food", short: "bring food",
            note: "Allergy or diet note", notePh: "e.g., contains peanuts, vegetarian", slot: "Category" },
    work: { button: "Sign up to work this event", list: "Who's working", form: "Sign up to work", slots: "Shift or role",
            item: false, unit: "needed", none: "Volunteers", done: "You're signed up to work this event. Thanks!", label: "Work this event (volunteers)", short: "work this event",
            note: "Note", notePh: "e.g., I can stay late", slot: "Shift or role" },
    going: { button: "Sign up to go", list: "Who's going", form: "Sign up to go", slots: "Choose one",
             item: false, unit: "spots", none: "Going", done: "You're on the list. Thanks!", label: "Who's going (trips)", short: "who's going",
             note: "Note", notePh: "e.g., I need a ride", slot: "List" },
    // sql/011: one "Playing" list, names only, like "going"
    santa: { button: "Sign up for Dirty Santa", list: "Who's playing", form: "Sign up for Dirty Santa", slots: "Choose one",
             item: false, unit: "players", none: "Playing", done: "You're signed up for Dirty Santa. Thanks!", label: "Dirty Santa (gift exchange)", short: "Dirty Santa",
             note: "Note", notePh: "e.g., I might be a little late", slot: "List" }
  };
  // How many people have signed up: one person who brings two dishes (or takes two
  // shifts) counts once. Names are compared ignoring case, punctuation and spacing.
  function personKey(name) { return String(name || "").toLowerCase().replace(/[^\p{L}\p{N} ]/gu, "").replace(/\s+/g, " ").trim(); }
  function peopleCount(e) {
    var seen = {};
    (e.signups || []).forEach(function (x) { seen[personKey(x.name)] = true; });
    return Object.keys(seen).length;
  }
  // "2 people are bringing 3 dishes." / "1 person has signed up." (sentence = with period)
  function signupCount(e, sentence) {
    var n = peopleCount(e), d = (e.signups || []).length, end = sentence ? "." : "";
    if (!d) return (sentence ? "Nobody has" : "nobody has") + " signed up yet" + end;
    var who = n === 1 ? "1 person" : n + " people";
    if (signupKind(e) === "food") return who + (n === 1 ? " is" : " are") + " bringing " + (d === 1 ? "1 dish" : d + " dishes") + end;
    return who + (n === 1 ? " has" : " have") + " signed up" + end;
  }
  function signupKind(e) { return e && SIGNUP[e.signup_kind] ? e.signup_kind : "food"; }
  function signupSpec(e) { return SIGNUP[signupKind(e)]; }
  // Has an officer left this event's sign-up open? (events.signup_open, sql/010; open by
  // default, and open when the database doesn't say). The site-wide switch is separate.
  function signupOpen(e) { return !!e && e.signup_open !== false; }
  var ERRORS = {
    signups_closed: "Sign-up is closed right now. Ask a club officer.",
    signup_closed: "Sign-up for this event is closed. Ask a club officer.",
    no_signup: "Sign-up is not set up for this event.",
    event_past: "This event has already happened, so sign-up is closed.",
    no_name: "Enter your name.",
    no_item: "Say what you're bringing.",
    bad_slot: "Choose one of the options.",
    full: "This sign-up list is full. Ask a club officer.",
    slot_full: "That one is full. Choose another, or ask a club officer.",
    duplicate: "That exact sign-up is already on the list.",
    not_yours: "This sign-up can only be changed from the device that made it. Ask a club officer.",
    unauthorized: "Officer code not accepted.",
    no_title: "Give the event a title.",
    no_date: "Choose a date.",
    bad_value: "One of the values could not be saved. Check the date, times and type.",
    duplicate_event: "An event with this title is already on that date.",
    code_too_short: "Use at least 8 characters for the officer code.",
    not_found: "That event no longer exists. Reload the page.",
    unknown_action: "Unknown action.",
    network: "Could not reach the club database. Check your connection and try again.",
    disabled: "Online sign-up is not switched on yet."
  };

  function live() { return CONFIG.enabled || !!localApi; }
  function rpc(fn, args) {
    if (!live()) return Promise.resolve({ ok: false, error: "disabled" });
    return fetch((localApi || CONFIG.supabaseUrl) + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: { "Content-Type": "application/json", "Accept": "application/json", "apikey": CONFIG.supabaseKey, "Authorization": "Bearer " + CONFIG.supabaseKey },
      body: JSON.stringify(args || {})
    }).then(function (res) {
      return res.json().catch(function () { return null; }).then(function (body) {
        if (!res.ok) return { ok: false, error: "http_" + res.status, detail: body && (body.message || body.hint) };
        if (!body || typeof body !== "object") return { ok: false, error: "bad_response" };
        return body;
      });
    }, function (e) { return { ok: false, error: "network", detail: String(e) }; });
  }
  function errorText(r) {
    if (!r) return ERRORS.network;
    if (ERRORS[r.error]) return ERRORS[r.error];
    if (r.error && r.error.indexOf("http_") === 0) return "Server error (" + r.error.slice(5) + ")" + (r.detail ? ": " + r.detail : "") + ".";
    return r.error || "Something went wrong.";
  }

  // ---------------------------------------------------------------- dates (local wall clock, Somerset KY)
  var DOW = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
  var MON = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
  function todayISO() {
    try { return new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date()); }
    catch (e) { var d = new Date(); return d.getFullYear() + "-" + pad(d.getMonth() + 1) + "-" + pad(d.getDate()); }
  }
  function pad(n) { return (n < 10 ? "0" : "") + n; }
  function parts(iso) { var m = /^(\d{4})-(\d\d)-(\d\d)/.exec(iso || ""); return m ? { y: +m[1], m: +m[2], d: +m[3] } : null; }
  function dow(iso) { var p = parts(iso); return new Date(Date.UTC(p.y, p.m - 1, p.d)).getUTCDay(); }
  function longDate(iso, withYear) { var p = parts(iso); return DOW[dow(iso)] + ", " + MON[p.m - 1] + " " + p.d + (withYear ? ", " + p.y : ""); }
  function shortDate(iso) { var p = parts(iso); return DOW[dow(iso)].slice(0, 3) + ", " + MON[p.m - 1].slice(0, 3) + " " + p.d; }
  function monthKey(iso) { return iso.slice(0, 7); }
  function monthLabel(key) { var p = parts(key + "-01"); return MON[p.m - 1] + " " + p.y; }
  function clock(t) {
    if (!t) return "";
    var m = /^(\d\d):(\d\d)/.exec(t), h = +m[1], mm = m[2];
    return ((h % 12) || 12) + ":" + mm + " " + (h < 12 ? "AM" : "PM");
  }
  function timeLabel(e) {
    if (!e.start_time) return "All day";
    return clock(e.start_time) + (e.end_time ? " – " + clock(e.end_time) : "");
  }
  function dateLabel(e, withYear) {
    if (e.ends_on && e.ends_on !== e.starts_on) return shortDate(e.starts_on) + " – " + shortDate(e.ends_on) + (withYear ? ", " + parts(e.ends_on).y : "");
    return longDate(e.starts_on, withYear);
  }
  function daysBetween(a, b) { var A = parts(a), B = parts(b); return Math.round((Date.UTC(B.y, B.m - 1, B.d) - Date.UTC(A.y, A.m - 1, A.d)) / 864e5); }
  function relDays(today, iso) {
    var n = daysBetween(today, iso);
    return n === 0 ? "today" : n === 1 ? "tomorrow" : n > 1 ? "in " + n + " days" : "";
  }
  function isPast(e, today) { return (e.ends_on || e.starts_on) < today; }
  function esc(s) {
    return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; });
  }

  // ---------------------------------------------------------------- schedule
  // { live, today, signups_open, events, error }; falls back to data/events.json.
  function load(root) {
    var fallback = function (why) {
      return fetch((root || "./") + "data/events.json").then(function (r) { return r.json(); }).then(function (d) {
        return { live: false, today: todayISO(), signups_open: false, events: d.events, footnotes: d.flyer_footnotes, error: why };
      });
    };
    if (!live()) return fallback(null);
    return rpc("club_events", {}).then(function (r) {
      if (!r.ok) return fallback(r);
      return { live: true, today: r.today || todayISO(), signups_open: !!r.signups_open, events: r.events || [] };
    });
  }
  function upcoming(data) {
    return data.events.filter(function (e) { return !isPast(e, data.today); });
  }
  function nextGathering(data) {
    // the next scheduled club meeting, or failing that the next event with food sign-up
    var up = upcoming(data).filter(function (e) { return e.status === "scheduled"; }); // not postponed or cancelled
    return up.filter(function (e) { return e.kind === "meeting"; })[0] || up.filter(function (e) { return e.signup_enabled; })[0] || null;
  }

  // ---------------------------------------------------------------- flyers
  // msclub/flyers/flyers.json, oldest first (made by tools/msclub/flyers/make-flyers.mjs).
  // A flyer with an event date is current through that day, then it's archived; one
  // without an event date stays current until it's marked archived. Current event flyers
  // show on the home page (computers only); Officer tools lists them all.
  function loadFlyers(root) {
    return fetch((root || "./") + "flyers/flyers.json")
      .then(function (r) { return r.ok ? r.json() : { flyers: [] }; })
      .then(function (d) { return d.flyers || []; }, function () { return []; });
  }
  function flyerCurrent(f, today) { return !f.archived && (!f.event_date || f.event_date >= today); }
  function flyerOnHome(f, today) { return !!f.event_date && flyerCurrent(f, today); }
  // an event's info page (msclub/events/<page>/; see sql/006_club_event_pages.sql), or null
  function pageUrl(root, e) { return e && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(e.page || "") ? (root || "./") + "events/" + e.page + "/" : null; }
  function plainDate(iso) { var p = parts(iso); return MON[p.m - 1] + " " + p.d + ", " + p.y; }

  // ---------------------------------------------------------------- visit counter
  // Each browser keeps a random ID (localStorage "club-visitor"); every club page that loads
  // this script sends it once per page load with the page's name, and the database keeps
  // only its sha256, the day and a view count (sql/007_club_visits.sql, 008). No cookies, IP
  // addresses or names. All traffic counts, Officer tools included (Justin's call).
  var VISITOR_KEY = "club-visitor";
  function newId() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    var b = crypto.getRandomValues(new Uint8Array(16)), s = "";
    for (var i = 0; i < b.length; i++) s += (b[i] < 16 ? "0" : "") + b[i].toString(16);
    return s;
  }
  function visitorId() {
    try {
      var v = localStorage.getItem(VISITOR_KEY);
      if (!v || !/^[0-9a-f]{8}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{4}-?[0-9a-f]{12}$/.test(v)) {
        v = newId();
        localStorage.setItem(VISITOR_KEY, v);
      }
      return v;
    } catch (e) { return null; } // storage blocked: this browser isn't counted
  }
  // "home", "schedule", "event", "signup", "officers" or "events/<page>"; null for the QR
  // poster and anything else
  function pageKey() {
    var m = /\/msclub\/(.*)$/.exec(location.pathname);
    if (!m) return null;
    var p = m[1].replace(/index\.html$/, "").replace(/\/$/, "");
    if (p === "") return "home";
    if (/^qr(\/|$)/.test(p)) return null;
    return /^[a-z0-9]+(-[a-z0-9]+)*(\/[a-z0-9]+(-[a-z0-9]+)*)?$/.test(p) && p.length <= 60 ? p : null;
  }
  function countVisit() {
    var page = pageKey(), id = page && live() ? visitorId() : null;
    if (id) rpc("club_visit", { p_visitor: id, p_page: page }); // fire and forget: a failure never shows
  }
  countVisit();

  window.Club = {
    config: CONFIG, live: live, isLocal: function () { return !!localApi; }, rpc: rpc, errorText: errorText,
    KINDS: KINDS, SIGNUP: SIGNUP, signupKind: signupKind, signupSpec: signupSpec, signupOpen: signupOpen, peopleCount: peopleCount, signupCount: signupCount, todayISO: todayISO, parts: parts, longDate: longDate, shortDate: shortDate, monthKey: monthKey,
    monthLabel: monthLabel, timeLabel: timeLabel, dateLabel: dateLabel, clock: clock,
    relDays: relDays, isPast: isPast, esc: esc, load: load, upcoming: upcoming, nextGathering: nextGathering, MON: MON, DOW: DOW,
    loadFlyers: loadFlyers, flyerCurrent: flyerCurrent, flyerOnHome: flyerOnHome, plainDate: plainDate, pageUrl: pageUrl
  };
})();
