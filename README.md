# رحلة الخريج | Graduate Journey

A responsive Arabic-first graduation portal prototype for the Graduate Journey hackathon (6–8 December 2026). Built for a four-person team.

## Start here

Requirements: Node.js 20.9 or newer and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000 and enter a demo student ID: `s202077581` (a woman) or `s202220602` (a man). More are in `src/data/mock_graduates.json`. To see another day, tap the countdown at the top: the stations only open from 21 March 2027.

The site is one page built with Next.js App Router, TypeScript and Three.js through React Three Fiber. See `docs/PLAN.md` for the design and what's next, `docs/COLORS.md` for the colours, and `docs/PROJECT_CONTEXT.md` for the translated brief.

## Where things are

| Path | What it holds |
|---|---|
| `src/data/` | Stations, demo graduates, and college counts and colours. Change a date or a college here and the site follows. `transport.json` holds the graduates' car parks, bus stops, gathering building and gate, for both the campus map and the cards. |
| `scripts/board.py` | Builds `src/data/board.json`, the campus map, from `transport.json` and the OpenStreetMap data saved in `scripts/campus.osm.gz`. Run `npm run map` after changing a car park, bus stop, bus line, drop-off or the gathering point. |
| `scripts/check-data.mjs` | Checks the data files against each other: `npm run check`, and before every build. |
| `src/lib/` | Logic without UI: today's station, Riyadh time, CAD seating layout, shared 3D/2D stadium routes, OSM-to-stadium coordinate conversion (`campusCoord.ts`), what the flat map shows at each station, what each card says |
| `src/components/journey/` | The page: top bar, cards, welcome screen, date control, scrolling, stadium view tools |
| `src/components/world/` | The 3D world, station 7→8 flat-map-to-3D transition (`gateTransition.ts`), and lightweight 2D SVG stadium fallback (`StadiumMap2D.tsx`) |
| `src/components/world/layout.ts` | Where each scene stands and how the camera sees each station |
| `src/components/world/scenes/` | One file per scene, including the stadium bowl (`stands.ts`), the Building 54 → East Gate walk (`GateWalk.tsx`), who walks where in the certificate show (`ceremony.ts`), and surrounding landmarks (`Surroundings.tsx`) |
| `src/components/world/buildings/` | Real campus buildings (`Building54.tsx`, `Building57.tsx`, `Building60.ts`), each ready to place anywhere |

## Team workflow

- Create a branch per task: `feat/<short-name>`, `fix/<short-name>`, or `docs/<short-name>`.
- Open a pull request into `main`; ask one teammate to review before merging.
- Keep demo data clearly labeled. Do not commit real graduate personal data or secrets.
- Suggested work split for four contributors is in the project context document.

## Available scripts

- `npm run dev` — local development server
- `npm run build` — production build
- `npm run start` — serve the production build
- `npm run lint` — ESLint
- `npm run map` — rebuild the campus map after editing `transport.json` (needs Python 3, no internet)
- `npm run check` — check the data files; `npm run build` runs it first

## Changing the data

Edit the JSON in `src/data/`; there is nothing to change in the code.

- **Dates, times, steps, dress code, invitations** (`stations.json`), **graduates** (`mock_graduates.json`), including each graduate's own pickup place: the site follows straight away.
- **Car parks, bus stops, bus lines, drop-offs, the gathering point** (`transport.json`): the cards follow straight away; then run `npm run map` so the campus map draws them too, and look at the parking and bus stations.
- Run `npm run check`. It stops with a clear message if the files disagree, such as a map that no longer matches `transport.json`, a gathering point outside its building, or a station that closes before it opens. A build runs the same check and refuses to deploy until it passes.

Still in the code: the stadium-side scenes (the station 8 walk, the 2D stadium map) are built around Building 54 as the gathering building.

## GitHub Pages

In the repository's **Settings → Pages**, set **Source** to **GitHub Actions**.
The deployment workflow publishes a static export on every push to `main`.
It reads the site's base path from GitHub Pages so Next.js assets load under
the repository URL.

## Source brief

The original Arabic hackathon brief is preserved at [`هاكاثون حفل التخرج، رحلة الخريج.pdf`](./هاكاثون%20حفل%20التخرج،%20رحلة%20الخريج.pdf).
