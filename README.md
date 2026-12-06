# Biology at SCC

**Biology at SCC** is the public-facing home for undergraduate research and
scholarly work at Somerset Community College (SCC).

The site is published with [GitHub Pages](https://pages.github.com/) at
<https://biologyatscc.com> and is built to grow over time. It is not tied to a single course, semester or
research project.

## Structure

The site is organized into recurring showcases:
  - **Honors Symposium** — student Honors Symposium projects
  - **Profiles** — student research profiles
  - **Posters & Presentations** — student posters and conference presentations
  - **Archive** — a growing archive of past student work

## Site structure

```
.
├── index.html                          # Homepage
├── assets/                             # Shared styles
├── honors-symposium/                   # Honors Symposium projects
├── profiles/                           # Student research profiles
├── posters-presentations/              # Posters & presentations
├── archive/                            # Archive of past work
├── labs/                               # Live classroom tools and lab-day briefings (BIO 151)
├── buzzer/                             # Game-show buzzers for class review games
├── research/freshwater/                # Freshwater Ecology & Watershed Research portal
├── tools/freshwater-portal/            # Portal generator, link checker, DOI verifier (Node, no deps)
└── docs/                               # Project documentation (docs/bio151-live-lab/, docs/freshwater-portal/)
```

Each top-level folder is its own page (or will grow into a small section of
pages) and is meant to be extended independently as new students and faculty
work come in. No folder is scoped to a particular semester or course.

## Live labs

`labs/bio151-spectro/` is a phone data-entry form plus a classroom dashboard
for live spectrophotometry labs. It is static like the rest of the site but
stores readings in a Supabase database through RPC functions (students pick a
group number; student names are visible only with the instructor key).
See `docs/bio151-live-lab/README.md` for architecture, URLs and operations.

`labs/bio151-gel/` is a read-only student briefing for the BIO 151 Genetic
Screening Lab (team roles, game plan, lab map), sent to students as a link by
text message. Plain HTML and CSS, no database. See `docs/bio151-gel/README.md`.

## Buzzer

`buzzer/` is a game-show buzzer for class review games: students buzz in from their phones
at `biologyatscc.com/buzzer`, the instructor runs the game from `buzzer/host/` (teams,
timers, lockouts after a wrong answer, scores, undo), and `buzzer/screen/` is the classroom
display. Same Supabase pattern as the live lab, plus Realtime broadcasts for instant updates.
See `docs/buzzer/README.md`.

## Freshwater research portal

`research/freshwater/` is the Freshwater Ecology & Watershed Research portal: an open
textbook unit on cyanobacteria, an interactive map of Allen Branch and its watershed built
on live USGS and Kentucky GIS services, a resource library, a verified research-paper
library, an organism atlas, and the structure for student field research. Pages are
static HTML; shared navigation and data-driven lists are regenerated in place with
`node tools/freshwater-portal/build.mjs` (check with `--check`). See
`docs/freshwater-portal/README.md`.

## Publishing

The site deploys automatically to GitHub Pages via GitHub Actions
(`.github/workflows/pages.yml`) on every push to `main`. There is no build
step — the repository is plain static HTML/CSS.

The domain `biologyatscc.com` is on Cloudflare DNS and points at GitHub Pages.
The Math & Science Club is at `biologyatscc.com/msclub`. The DNS records and the
GitHub setting are in `docs/DOMAIN.md`.

## Search engines

The whole site is **kept out of search engines** for now (Justin's call, 2026-11-16, after
the club schedule showed up on Bing). It may go public one day.

- Every HTML page has `<meta name="robots" content="noindex, nofollow">` right after its
  viewport tag. New pages need it too; `node tools/check-noindex.mjs` fails if any page
  is missing it.
- `robots.txt` blocks only the files that can't carry that tag (PDFs and pictures). The
  pages themselves stay crawlable on purpose: a search engine has to read a page to see the
  tag, and a page blocked by `robots.txt` that is already listed would stay listed.
- Pages already in Bing or Google drop out as they are recrawled, usually within days to a
  few weeks. Removal requests in Bing Webmaster Tools and Google Search Console are faster,
  but need the domain verified there first.
- This hides the site from searches only. Anyone with a link or the QR code can still open
  every page.

**To make the site public:** remove the robots meta tag from the pages that should be
listed, empty `robots.txt` (or delete it), and update `tools/check-noindex.mjs` to match.

## License

Unless noted otherwise, content in this repository is licensed under the
[Creative Commons Attribution 4.0 International License](LICENSE) (CC BY
4.0).
