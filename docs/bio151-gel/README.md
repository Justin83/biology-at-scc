# BIO 151 Genetic Screening Lab — student briefing

A single phone-friendly page that students read in 1–3 minutes before the lab: the
objective, the three team roles, the lab itinerary and the lab map. It is sent by text
message. It is **not** a replacement for the printed laboratory procedure, and it holds
no student names and no grading information.

- **Student URL:** <https://biologyatscc.com/labs/bio151-gel/> (no sign-in)
- **Lab day:** Monday, December 7, 2026
- **Files:** `labs/bio151-gel/index.html` (all the text) and `labs/bio151-gel/briefing.css`
  (layout and role colors). It also loads the shared Live Lab styles,
  `labs/bio151-spectro/lab.css`, for the header, fonts, light/dark colors and cards.
- **No database, no JavaScript.** It works on any phone browser and loads instantly.
- `noindex`, like the other student lab pages: search engines leave it out, but anyone
  with the link can open it. The page has link-preview tags, so a text message shows the
  title and a one-line description.

## Editing

Everything is plain HTML in `labs/bio151-gel/index.html`, in clearly marked blocks:

| Block | What to change |
|---|---|
| `TITLE` | Title, course line, date. Keep the `<time datetime="YYYY-MM-DD">` in step with the visible date. |
| `OBJECTIVE` | One short paragraph. |
| `TEAM ROLES` | One `<article class="role" data-role="lm/dt/mt">` per role: bullets are `<li>`, the closing note is `<p class="note">`. |
| `LAB ITINERARY` | One `<li>` per step; **numbers are automatic**, so steps can be added, removed or reordered. `<span class="dur">` is the time estimate. `<p class="flag">` marks an instructor checkpoint (yellow). `<p class="who">` names the role that leads the step. Step 2's two side-by-side tracks are `<div class="track">`. |
| `LAB MAP` | The floor diagram (below). |

Role colors are set once in `briefing.css` (`--lm` blue, `--dt` purple, `--mt` amber, with
lighter versions for dark mode); `data-role="lm"` etc. applies them. The lab map should
use the same three colors.

For the link preview, the `og:title` and `og:description` lines in the `<head>` are the
text a phone shows under the link.

## Lab map (pending)

The page reserves a 4:3 slot (`<div class="map-slot">`, "Lab map coming soon") so
nothing moves when the diagram is added. The diagram will show the three active
workstations, numbered seats, role assignments, equipment, alternative DNA loading seats
and shared supply stations. It is to be recreated as a clean SVG from Justin's reference
drawing; no layout has been drawn yet.

To add it:

1. Save the drawing as `labs/bio151-gel/lab-map.svg`, with a `viewBox` and no fixed
   `width`/`height`, so it scales to the phone. Use the role colors above, text no
   smaller than about 14 px at phone width, and a light background (the frame is white
   in both light and dark mode).
2. In `index.html`, replace the whole `<div class="map-slot">…</div>` with:

   ```html
   <a class="map-zoom" href="lab-map.svg">
     <img src="lab-map.svg" alt="Lab floor map: three workstations, numbered seats with
     role assignments, equipment, alternative DNA loading seats and shared supply stations.">
   </a>
   ```

   Tapping the map opens it on its own, where students can pinch to zoom.
3. Update the `<figcaption>` (for example "Tap the map to zoom").

## Checking it

Open the page at phone width (375 px and 320 px) in light and dark mode: nothing should
scroll sideways, and every step and role should read without zooming. Checked on
2026-12-06 in both modes at both widths.

## After the lab

Leave the page up, or add a "This lab is finished" note at the top like the
spectrophotometry entry on `labs/index.html`.
