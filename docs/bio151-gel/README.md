# BIO 151 Genetic Screening Lab — student briefing

A single phone-friendly page that students read in 1–3 minutes before the lab: the
objective, the three team roles, the game plan and the lab map. It is sent by text
message. It is **not** a replacement for the printed laboratory procedure, and it holds
no student names and no grading information.

- **Student URL:** <https://biologyatscc.com/labs/bio151-gel/> (no sign-in)
- **Lab day:** Monday, December 7, 2026
- **Files** in `labs/bio151-gel/`:
  - `index.html`: all the text;
  - `briefing.css`: layout, role colors and the light-only colors;
  - `lab-map.svg`: the floor map.
  It also loads the shared Live Lab styles, `labs/bio151-spectro/lab.css`, for the header,
  fonts and cards.
- **Always light mode**, whatever the phone's setting (Justin's call, 2026-12-06).
  `briefing.css` sets the light colors after `lab.css`, and `color-scheme: light only` stops
  browsers from darkening the page on their own.
- **No database, no JavaScript.** It works on any phone browser and loads instantly.
- `noindex, nofollow`, like every page on the site: search engines leave it out, but
  anyone with the link can open it. The page has link-preview tags, so a text message shows
  the title and a one-line description (the `og:title` and `og:description` lines).

## Editing

Everything is plain HTML in `labs/bio151-gel/index.html`, in clearly marked blocks:

| Block | What to change |
|---|---|
| `TITLE` | Title, course line, date. Keep the `<time datetime="YYYY-MM-DD">` in step with the visible date. |
| `OBJECTIVE` | One short paragraph. |
| `TEAM ROLES` | One `<article class="role" data-role="lm/dt/mt">` per role: bullets are `<li>`, the closing note is `<p class="note">`. |
| `THE GAME PLAN` | The vertical timeline (below). |
| `LAB MAP` | The map image and its key. |

### The game plan

**Phase I, Electrophoresis**, is the primary objective: the whole class works through it,
and it carries a green "Primary objective" badge. It is the timeline, an
`<ol class="plan">`. Each stage is one `<li class="stage">`, in order; the dots and the
connecting line draw themselves, so stages can be added, removed or reordered.

**Phase II, Staining and Storage**, is done by the instructor or volunteers. It sits apart
in its own dashed gray box (`<div class="phase-two">`), with an "Instructor or volunteers"
badge and no timeline line. Each step is one row:
`<li><span class="t">30–35 min</span> Rinsing and Destaining</li>`. The badge text is the
`<span class="phase-tag">` in each phase heading.

A Phase I stage:

```html
<li class="stage">
  <p class="when"><b>27–32</b> min</p>      <!-- the minute label -->
  <div class="what">
    <h4>DNA Loading</h4>
    <ul>
      <li>Share micropipetting responsibilities.</li>
    </ul>
  </div>
</li>
```

- **Simultaneous activities:** give the stage `class="stage together"` (a filled dot), add
  `<span class="same-time">At the same time</span>` after the stage name, and put one lane
  per activity inside `<div class="lanes">`:

  ```html
  <div class="lane" data-role="dt">
    <span class="tags"><b class="tag">DT</b></span>
    <span>Prepare the electrophoresis chamber.</span>
  </div>
  ```

  `data-role` is `lm`, `dt`, `mt` or `lm-mt` (a shared lane: two tags, a two-color stripe).
  Lanes stack on phones and sit side by side on wider screens.

Role colors are set once in `briefing.css` (`--lm` blue, `--dt` purple, `--mt` amber) and
used by the role cards, the game plan and the map.

## Lab map

`lab-map.svg` recreates Justin's reference drawing (December 6, 2026). Nothing in the layout
was added or moved:
- the counter with two sinks;
- five benches, the outer two unused;
- Stations 1–3, with the TAE Buffer and Stain Station at the far end of Station 2;
- each station's power supply, gel box, pull-out work surface and alternative gel-loading
  seat on the DNA Technician's side;
- the seats: Station 1 MT / DT / LM, Station 2 DT / LM, Station 3 DT / MT / LM.

Three changes for phones:
- the seats use the role colors, instead of one dark blue;
- the seat and station labels are enlarged;
- the key is HTML below the map, so it reflows and stays readable.

On phones the map runs edge to edge. Tapping it opens the SVG by itself, where students
can pinch to zoom.

The SVG is hand-written: the coordinates and a short guide are at the top of the file.
Keep comments in it free of double hyphens, which make the file invalid, and the image
then fails to load.

## Checking it

Open the page at phone width (375 px and 320 px): nothing should scroll sideways, and
every stage, role and map label should read without zooming. Also check with the phone in
dark mode, where the page should stay light. Checked on 2026-12-06.

## After the lab

Leave the page up, or add a "This lab is finished" note at the top like the
spectrophotometry entry on `labs/index.html`.
