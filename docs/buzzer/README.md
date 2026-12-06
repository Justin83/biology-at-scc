# Buzzer — game-show buzzers for class review games

Students buzz in from their phones; the instructor runs the game from a computer, a phone,
or both at once; a classroom screen shows who buzzed, the clock and the scores. Built for
Justin's class review games (not the Math & Science Club).

**Status (2026-12-02):** live at biologyatscc.com/buzzer. The database part was applied to
the SyllaBased Supabase project on 2026-12-02 with Justin's approval, as migrations
`buzzer_v1`, `buzzer_v1_settings_merge` and `buzzer_v2_scores_setting`;
`buzzer/sql/001_buzzer.sql` is the combined current version. Tested:
`node buzzer/tests/api-test.mjs` (69 checks pass; press-to-broadcast about 0.15 s), and a
full game in a browser with host, TV screen and players (join, buzz order, lockout, reopen,
correct, undo, end game, Keep score on and off).

**Scoring is off by default:** the class game board (e.g. Jeopardy) keeps score and the
buzzer only handles buzzing. Turn on **Keep score in the buzzer** when making the game, or
any time in *Timers and rules*, to get points, a scoreboard on the TV, and scores on phones.

## Pages

| URL | For | What it does |
|---|---|---|
| `https://biologyatscc.com/buzzer/` | students | Type the 4-character code (or scan the QR), type a name, tap a team, then a big **BUZZ** button. The phone shows "#2", "Your turn!" with the clock, "Locked out", and the scores. The space bar buzzes on a computer. |
| `https://biologyatscc.com/buzzer/host/` | instructor | Start a game (teams or everyone on their own), then run it: open/lock the buzzers, **Correct** / **Wrong**, points, teams and players, timers and rules, **Undo**. |
| `https://biologyatscc.com/buzzer/screen/?g=CODE` | classroom TV | Big join code and QR before the first question; then "BUZZ NOW!", who has the floor (in the team's color), the countdown, buzz order with time gaps, and the scoreboard. Click once to turn sound on; **F** full screen, **J** join info. |

All pages are `noindex, nofollow` like the rest of the site.

## Running a game

1. Open **biologyatscc.com/buzzer/host/** on the classroom computer, name the game, pick
   **In teams** (2–8 teams, rename and recolor them) or **Each student on their own**, and
   press **Start the game**.
2. **Open TV screen** shows the join code and QR on the projector. Students join at
   biologyatscc.com/buzzer with the code.
3. To run it from your phone as well, press **Host on another device** and scan that QR with
   your phone. Both stay in step. Don't show that QR to the class: anyone with it can run the game.
4. For each question: read it, then **Open buzzers** (with Keep score on, pick its value
   first: 100–500 or any number). The first buzz gets the floor and the answer clock starts.
   The host page, the TV and every phone list who buzzed as **1st, 2nd, 3rd…** with the
   student's name, team and time gap. **Correct** ends the question (and gives that team the
   points when Keep score is on). **Wrong** locks that team out of the question, and the
   buzzers reopen for everyone else (or the next team already in line answers, if you chose
   that). When every team is locked out, the question ends. Then **Next question**.
5. **Undo** puts back the state before the last action (open, lock, correct, wrong, skip,
   next, restart, score change). **Skip question** ends it with no points; **Restart
   question** clears its buzzes.
6. **Rename game** (top of the host page) changes the game's name on every screen.
7. **End game** (bottom of *Timers and rules*) deletes the game and its student names at once.
   Games left alone are deleted 3 days after their last use.

Keyboard on the host computer: **Space** open/lock · **C** correct · **W** wrong · **N** next
· **S** skip · **U** undo.

## Timers and rules (change any time, from the host page)

| Setting | Default | Meaning |
|---|---|---|
| Keep score in the buzzer | off | On: question values, points, scoreboard on the TV, scores on phones |
| Answer clock | on, 10 s | Starts when someone gets the floor. At 0 the screens show "Time!" |
| Clock after a wrong answer | same | A shorter (or longer) clock for the next team's try |
| Time's up counts as wrong | off | On: the host page marks it wrong by itself at 0 |
| Buzz-in clock | off, 10 s | Buzzers close if nobody buzzes in time |
| After a wrong answer | buzzers reopen | Or: the next team that already buzzed answers |
| A wrong answer locks out | the whole team | Or just that player (teammates may still buzz) |
| Wrong answers lose points | off | Takes the question's value away (shown only with Keep score on) |
| Penalty for buzzing early | off, 1 s | Buzzing before you open the buzzers locks that phone briefly |

Players can change their name any time, and their team only between questions (so a
locked-out team can't dodge the lockout). The host can move or remove any player.

## How it works

Same pattern as the BIO 151 Live Lab: static pages on GitHub Pages; data in the
**SyllaBased** Supabase project (`efxymeviokaocosmpqwf`) in a private `buzzer` schema the
REST API does not expose; the browser calls five `SECURITY DEFINER` functions with the public
publishable key.

| Function | Who | Does |
|---|---|---|
| `buzz_create(p_title, p_teams, p_settings)` | anyone | New game; returns the code and the host token (shown once, kept in the host's browser) |
| `buzz_state(p_code, p_token)` | anyone with the code | The game's state; with a token also says whether you're the host or which player |
| `buzz_join(p_code, p_name, p_team_id, p_token)` | anyone with the code | Join, or rename / switch team with your player token |
| `buzz_press(p_code, p_token)` | player | Buzz in |
| `buzz_host(p_code, p_token, p_action, p_args)` | host | Everything else (see the comment above it in the SQL) |

- **Fair order.** A buzz is stamped with the database clock (`clock_timestamp()`) when it
  arrives, before it waits for the game's row lock, so phones' own clocks never matter. A phone
  on a slow connection still arrives a little later; that is the only unfairness left.
- **Live updates.** Every change broadcasts the whole public state with Supabase Realtime
  (`realtime.send`, public topic `buzzer:<CODE>`), so screens update in well under a second.
  Each page also polls every 15 s (every 2 s while the live connection is down) and on
  waking up. Pages ignore a state older than the one they have (`game.version`).
- **Clocks** are drawn against the server's clock (each reply carries `server_now`), so
  every screen shows the same seconds.
- **Tokens** are 128-bit random; only SHA-256 hashes are stored. The host token reaches a
  second device in the URL fragment (`#k=…`, never sent to any server) and is then kept in
  that browser's localStorage.
- **Privacy.** Student names are visible to everyone in the game (it's a game) and are
  deleted with the game: on **End game**, or 3 days after its last use (checked whenever a
  new game is created). The broadcast copies in `realtime.messages` are dropped by Supabase
  after 3 days.
- **Limits.** 12 teams, 150 players per game; at most 60 new games an hour across the site.

## Files

```
buzzer/
├── index.html            student page
├── host/index.html       host page
├── screen/index.html     classroom screen
├── buzzer.css            shared styles (site color tokens, light/dark)
├── buzzer-api.js         RPC calls, live updates, server clock, QR, sounds
├── config.js             Supabase URL + publishable key (public by design)
├── sql/001_buzzer.sql    the database migration
├── tests/api-test.mjs    end-to-end test against the live project
└── vendor/               supabase-js 2.120.0 (MIT), qrcode-generator 1.4.4 (MIT)
```

## Testing

```
node buzzer/tests/api-test.mjs
```

Makes two throwaway games (teams and solo), plays them through every rule (order, lockouts,
reopen and next-in-line, clocks, penalties, undo, team and player changes, solo play) while
listening to the live channel, then ends them.

## Removing it

```sql
drop function if exists public.buzz_create(text, jsonb, jsonb), public.buzz_state(text, text),
  public.buzz_join(text, text, uuid, text), public.buzz_press(text, text),
  public.buzz_host(text, text, text, jsonb);
drop schema if exists buzzer cascade;
```
