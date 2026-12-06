#!/usr/bin/env node
// End-to-end test of the buzz_* database functions and the live broadcast, against
// the real Supabase project. Makes two throwaway games and ends (deletes) them.
//   node buzzer/tests/api-test.mjs
// Override the target with BUZZ_API_URL / BUZZ_API_KEY.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const DIR = path.dirname(fileURLToPath(import.meta.url));
const cfg = fs.readFileSync(path.join(DIR, "../config.js"), "utf8");
const URL_ = process.env.BUZZ_API_URL || cfg.match(/SUPABASE_URL:\s*"([^"]+)"/)[1];
const KEY = process.env.BUZZ_API_KEY || cfg.match(/SUPABASE_KEY:\s*"([^"]+)"/)[1];

let pass = 0, fail = 0;
function check(name, cond, detail) {
  if (cond) { pass++; console.log("  ok  " + name); }
  else { fail++; console.log("  FAIL " + name + (detail !== undefined ? "  → " + JSON.stringify(detail).slice(0, 400) : "")); }
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
async function rpc(fn, args) {
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: KEY, Authorization: "Bearer " + KEY },
    body: JSON.stringify(args)
  });
  const body = await res.json().catch(() => null);
  if (!res.ok) return { ok: false, error: "http_" + res.status, detail: body };
  return body;
}
const state = (code, token) => rpc("buzz_state", { p_code: code, p_token: token || null });
const join = (code, name, team, token) => rpc("buzz_join", { p_code: code, p_name: name, p_team_id: team || null, p_token: token || null });
const press = (code, token) => rpc("buzz_press", { p_code: code, p_token: token });
const hostFn = (code, token) => (action, args) => rpc("buzz_host", { p_code: code, p_token: token, p_action: action, p_args: args || {} });

// Live updates through the same browser library the pages use.
const supabase = new Function(fs.readFileSync(path.join(DIR, "../vendor/supabase-js/supabase.js"), "utf8") + "\nreturn supabase;")();
const sb = supabase.createClient(URL_, KEY, { auth: { persistSession: false, autoRefreshToken: false } });
function listen(code) {
  const got = { states: [], ended: 0, subscribed: false };
  const ch = sb.channel("buzzer:" + code, { config: { broadcast: { self: false }, private: false } })
    .on("broadcast", { event: "state" }, (m) => got.states.push({ at: Date.now(), s: m.payload }))
    .on("broadcast", { event: "ended" }, () => got.ended++)
    .subscribe((st) => { if (st === "SUBSCRIBED") got.subscribed = true; });
  got.close = () => sb.removeChannel(ch);
  return got;
}
async function waitFor(fn, ms = 4000) {
  const t = Date.now();
  while (Date.now() - t < ms) { if (fn()) return true; await sleep(50); }
  return false;
}

console.log("Team game");
let r = await rpc("buzz_create", { p_title: "API test", p_teams: [{ name: "Red", color: "#d6372b" }, { name: "Blue" }, { name: "Green" }], p_settings: { answer_seconds: 10 } });
check("create", r.ok && /^[A-Z0-9]{4}$/.test(r.code) && r.host_token && r.state.teams.length === 3, r);
const code = r.code, hostToken = r.host_token, H = hostFn(code, hostToken);
const [red, blue, green] = r.state.teams.map((t) => t.id);
check("default team color fills in", r.state.teams[1].color === "#2a78d6", r.state.teams[1]);
check("settings defaults", r.state.game.settings.after_wrong === "reopen" && r.state.game.settings.lockout === "team" && r.state.game.settings.answer_timer === true && r.state.game.settings.scores === false);
check("wrong host token refused", (await hostFn(code, "0".repeat(32))("open")).error === "unauthorized");
check("unknown code", (await state("ZZZ1")).error === "not_found");   // 1 is never used in codes

const live = listen(code);
check("live channel subscribed", await waitFor(() => live.subscribed, 8000));

check("join needs a name", (await join(code, "  ", red)).error === "name_required");
check("join needs a team", (await join(code, "Nobody")).error === "pick_team");
const R1 = await join(code, "Rita", red), R2 = await join(code, "Ravi", red), B1 = await join(code, "Bea", blue), G1 = await join(code, "Gus", green);
check("four players join", [R1, R2, B1, G1].every((x) => x.ok && x.token), [R1, R2, B1, G1].map((x) => x.error));
r = await state(code, R1.token);
check("state knows the player", r.role === "player" && r.me === R1.player_id && r.players.length === 4);
check("state knows the host", (await state(code, hostToken)).role === "host");
check("viewer state has no role", (await state(code)).role === "viewer");

console.log("Early buzz");
check("press while closed", (await press(code, R1.token)).status === "closed");
await H("settings", { settings: { early_penalty: true, early_penalty_ms: 600 } });
check("early press penalized", (await press(code, B1.token)).status === "early");
check("still in penalty", (await press(code, B1.token)).status === "penalty");
await sleep(700);

console.log("First buzz, order, lockout, reopen");
r = await H("open");
check("open", r.ok && r.state.game.phase === "open" && r.state.game.attempt === 1, r);
const t0 = Date.now();
const [pb, pr, pg] = await Promise.all([press(code, B1.token), press(code, R1.token), press(code, G1.token)]);
check("three simultaneous buzzes accepted", [pb, pr, pg].every((x) => x.status === "buzzed"), [pb, pr, pg]);
r = await state(code);
check("floor is the earliest buzz", r.game.phase === "answering" && r.game.floor_buzz_id === r.buzzes[0].id && r.buzzes.length === 3, r.buzzes);
check("answer clock running", r.game.answer_deadline > r.server_now + 8000 && r.game.answer_deadline <= r.server_now + 10500);
check("teammate can't also buzz", (await press(code, R2.token)).status === "teammate");
check("can't buzz twice", (await press(code, R1.token)).status === "already");
check("broadcast arrived after a buzz", await waitFor(() => live.states.some((x) => x.at >= t0 && x.s.buzzes.length >= 1)));
{
  const hit = live.states.find((x) => x.at >= t0 && x.s.buzzes.length >= 1);
  if (hit) console.log(`       (press sent → broadcast received: ${hit.at - t0} ms, including this computer's network)`);
}
const firstTeam = r.buzzes[0].team_id, floorId = r.game.floor_buzz_id;
const tokenOf = { [red]: R1.token, [blue]: B1.token, [green]: G1.token };

r = await H("wrong", { expect: floorId });
check("wrong → buzzers reopen", r.ok && r.state.game.phase === "open" && r.state.game.attempt === 2 && !r.state.game.floor_buzz_id, r.state && r.state.game);
check("stale judge refused", (await H("wrong", { expect: floorId })).error === "nobody_answering");
check("locked-out team can't buzz", (await press(code, tokenOf[firstTeam])).status === "locked_out");
if (firstTeam === red) check("whole team locked out", (await press(code, R2.token)).status === "locked_out");
const other = [red, blue, green].find((t) => t !== firstTeam);
r = await press(code, tokenOf[other]);
check("another team buzzes in", r.status === "buzzed" && r.position === 1 && r.state.game.floor_buzz_id, r);
check("player can't switch team mid-question", (await join(code, "Rita", blue, R1.token)).error === "wait_to_switch");

r = await H("correct", { expect: r.state.game.floor_buzz_id });
let score = r.state.teams.find((t) => t.id === other).score;
check("correct → +100, question over", r.state.game.phase === "done" && score === 100, r.state.teams);
check("buzz after question over is closed", (await press(code, tokenOf[other])).status === "closed");

r = await H("undo");
check("undo → back to answering, score back", r.ok && r.state.game.phase === "answering" && r.state.teams.find((t) => t.id === other).score === 0 && r.state.buzzes.every((b) => b.result !== "correct"), r.state && r.state.game);
check("undo restarts the clock", r.state.game.answer_deadline > r.state.server_now + 8000);
r = await H("correct", { expect: r.state.game.floor_buzz_id });
check("correct again", r.state.game.phase === "done");

console.log("Next in line, wrong answers lose points");
await H("settings", { settings: { after_wrong: "next", wrong_deducts: true, second_seconds: 5, early_penalty: false } });
r = await H("next", { value: 200 });
check("next question", r.state.game.phase === "locked" && r.state.game.question_no === 2 && r.state.game.value === 200 && r.state.buzzes.length === 0);
await H("open");
const s1 = await press(code, B1.token); await sleep(30); const s2 = await press(code, G1.token);
check("two in line", s1.position === 1 && s2.position === 2, [s1, s2]);
const before = (await state(code)).teams;
r = await H("wrong", { expect: s1.state.game.floor_buzz_id });
const gFloor = r.state.buzzes.find((b) => b.id === r.state.game.floor_buzz_id);
check("floor passes to the next in line", r.state.game.phase === "answering" && gFloor && gFloor.player_id === G1.player_id, r.state);
check("wrong answer lost 200", r.state.teams.find((t) => t.id === blue).score === before.find((t) => t.id === blue).score - 200);
check("second-try clock is 5 s", r.state.game.answer_deadline <= r.state.server_now + 5300 && r.state.game.answer_deadline > r.state.server_now + 3500);
r = await H("wrong", { expect: r.state.game.floor_buzz_id });
check("nobody else in line → buzzers reopen", r.state.game.phase === "open");
r = await press(code, R1.token);
check("last team buzzes", r.status === "buzzed");
r = await H("wrong", { expect: r.state.game.floor_buzz_id });
check("every team wrong → question over", r.state.game.phase === "done" && !r.state.game.floor_buzz_id, r.state.game);

console.log("Buzz-in clock, player lockout, team moves");
await H("settings", { settings: { buzz_timer: true, buzz_seconds: 2, lockout: "player", after_wrong: "reopen", wrong_deducts: false } });
r = await H("open");
check("open from done starts the next question", r.state.game.question_no === 3 && r.state.game.phase === "open" && r.state.game.buzz_deadline > r.state.server_now);
await sleep(2300);
check("too late after the buzz-in clock", (await press(code, B1.token)).status === "too_late");
await H("settings", { settings: { buzz_timer: false } });
r = await H("open");
check("open again restarts", r.state.game.phase === "open" && !r.state.game.buzz_deadline);
r = await press(code, R1.token);
r = await H("wrong", { expect: r.state.game.floor_buzz_id });
check("player lockout: teammate may still buzz", (await press(code, R2.token)).status === "buzzed");
check("player lockout: that player may not", (await press(code, R1.token)).status === "locked_out");
r = await H("restart");
check("restart clears the question", r.state.game.phase === "locked" && r.state.buzzes.length === 0);
r = await H("player_move", { player_id: R2.player_id, team_id: green });
check("host moves a player", r.state.players.find((p) => p.id === R2.player_id).team_id === green);
r = await join(code, "Rita R.", blue, R1.token);
check("player renames and switches between questions", r.ok && r.token === R1.token && r.state.players.find((p) => p.id === R1.player_id).team_id === blue);
r = await H("score", { team_id: green, delta: -50 });
check("manual score change", r.ok);
r = await H("team_add", { name: "Purple" });
check("add team", r.state.teams.length === 4 && r.state.teams[3].name === "Purple");
r = await H("team_remove", { team_id: r.state.teams[3].id });
check("remove team", r.state.teams.length === 3);
r = await H("player_remove", { player_id: G1.player_id });
check("remove player", !r.state.players.some((p) => p.id === G1.player_id));
check("removed player can't buzz", (await press(code, G1.token)).error === "not_player");
r = await H("reset_scores");
check("reset scores", r.state.teams.every((t) => t.score === 0));
r = await H("settings", { title: "Renamed", settings: { answer_seconds: 999, lockout: "bogus", solo: true } });
check("settings are clamped and solo can't change", r.state.game.title === "Renamed" && r.state.game.settings.answer_seconds === 300 && r.state.game.settings.lockout === "player" && r.state.game.settings.solo === false, r.state.game.settings);
r = await H("settings", { settings: { scores: true } });
check("keep score can be turned on", r.state.game.settings.scores === true, r.state.game.settings);
r = await H("settings", { settings: { scores: "yes" } });
check("bad keep-score value keeps the old one", r.state.game.settings.scores === true, r.state.game.settings);
r = await H("settings", { title: "Renamed again", settings: { scores: false } });
check("rename and keep score off", r.state.game.title === "Renamed again" && r.state.game.settings.scores === false, r.state.game);

const versions = live.states.map((x) => x.s.game.version);
check("broadcast versions only go up", versions.every((v, i) => i === 0 || v > versions[i - 1]), versions);
r = await H("end");
check("end game", r.ok && r.ended);
check("ended game is gone", (await state(code)).error === "not_found");
check("players hear it ended", await waitFor(() => live.ended > 0));
live.close();

console.log("Solo game");
r = await rpc("buzz_create", { p_title: "Solo test", p_teams: [], p_settings: { solo: true } });
check("create solo", r.ok && r.state.teams.length === 0 && r.state.game.settings.solo === true, r);
const sc = r.code, SH = hostFn(sc, r.host_token);
const A = await join(sc, "Ann"), Z = await join(sc, "Zed");
r = await state(sc);
check("each player gets their own team", r.teams.length === 2 && r.teams.map((t) => t.name).sort().join() === "Ann,Zed" && r.players.every((p) => p.team_id));
r = await join(sc, "Annie", null, A.token);
check("rename renames their team", r.state.teams.some((t) => t.name === "Annie"));
await SH("open");
r = await press(sc, Z.token);
r = await SH("correct", { expect: r.state.game.floor_buzz_id });
check("solo scoring", r.state.teams.find((t) => t.name === "Zed").score === 100);
r = await SH("player_remove", { player_id: A.player_id });
check("removing a solo player removes their team", r.state.teams.length === 1);
check("end solo game", (await SH("end")).ok);

console.log(`\n${pass} passed, ${fail} failed`);
await sb.removeAllChannels();
process.exit(fail ? 1 : 0);
