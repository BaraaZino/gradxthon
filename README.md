<div align="center">

# رحلة الخريج · Graduate Journey

**كل ما يحتاجه الخريج لحفل تخرجه، محطة بعد محطة.**

Everything a KFUPM graduate needs for the ceremony, as one 3D journey through 11 stations.

### [▶ Open the live site](https://baraazino.github.io/gradxthon/)

Phone, tablet and computer. Tap **خريج** or **خريجة** to go straight in.

![Next.js](https://img.shields.io/badge/Next.js-16-115f66) ![React](https://img.shields.io/badge/React-19-115f66) ![Three.js](https://img.shields.io/badge/Three.js-React_Three_Fiber-115f66) ![TypeScript](https://img.shields.io/badge/TypeScript-strict-115f66)

<img src="docs/images/laptop-gate.jpg" width="780" alt="Station 8: graduates walking from building 54 to the stadium's East Gate">

</div>

<div dir="rtl">

## الفكرة

كانت معلومات الحفل تصل إلى الخريج متفرقة بين الرسائل والإعلانات، فيبقى يسأل: متى؟ وأين؟ وماذا أفعل الآن؟

هنا يدخل الخريج برقمه الجامعي مرة واحدة، فيرى رحلته هو: موعد زيّه، ومواقفه، وبوابته، ومقعده، ودور كليته في المسيرة. كل محطة تجيب عن سؤال واحد، وتفتح الرحلة على محطة اليوم بتوقيت الرياض.

</div>

## What it looks like

| Welcome | Your status | Your bus | Your seat |
|:---:|:---:|:---:|:---:|
| <img src="docs/images/phone-welcome.jpg" width="190" alt="Welcome screen with the student ID box"> | <img src="docs/images/phone-status.jpg" width="190" alt="Station 1: the graduate's name on the class list"> | <img src="docs/images/phone-buses.jpg" width="190" alt="Station 7: bus stops on the campus map"> | <img src="docs/images/phone-seating.jpg" width="190" alt="Station 9: the graduate's seat in the stadium"> |

| The way in | The procession |
|:---:|:---:|
| <img src="docs/images/laptop-welcome.jpg" width="390" alt="The welcome room, with the campus map rolled up on the table"> | <img src="docs/images/laptop-procession.jpg" width="390" alt="Station 10: the colleges marching past the stage"> |

## The 11 stations

| # | Station | The question it answers |
|---|---|---|
| | **قبل الحفل** | **Before the ceremony** |
| 1 | حالة التخرج | Am I graduating? |
| 2 | موعد الزي | When do I collect my gown? |
| 3 | استلام الزي | Where do I collect it? |
| 4 | الدعوات | Whom do I invite, and how? |
| | **البروفة والوصول** | **Rehearsal and arrival** |
| 5 | البروفة | When and where is the rehearsal? |
| 6 | المواقف | Where do I park? |
| 7 | الحافلات | Where do I catch the bus? |
| 8 | الطريق إلى البوابة | Which way do I walk? |
| | **داخل الاستاد وبعده** | **Inside the stadium and after** |
| 9 | الجلوس | Where do I sit? |
| 10 | المسيرة | How do I walk in the procession? |
| 11 | بعد الحفل | How do I leave, and what's next? |

## Highlights

- **One continuous world.** The map on the welcome table unrolls and the campus rises out of it. Later, the flat bus map turns into the 3D stadium the same way.
- **Every seat in its place.** All 2,986 seats follow the official seating chart and class 56's numbers. Graduates can zoom to their own seat, or see the stage from it.
- **The procession, with your place in it.** Colleges march in the official order, and the card says when yours goes.
- **Real campus map.** Buildings, car parks and bus lines sit on OpenStreetMap data, and each car park and stop opens in Google Maps.
- **Guest cards.** Name each guest and send them a card on WhatsApp with their gate and its location. Guest names stay on the device.
- **Works on weaker devices.** The 3D lowers its resolution when a device is slow, a flat plan of the stadium replaces it if it can't run, and `prefers-reduced-motion` is respected.

## Run it

You need Node.js 20.9 or newer.

```bash
git clone https://github.com/BaraaZino/gradxthon.git
cd gradxthon
npm install
npm run dev
```

Open http://localhost:3000, then:

1. Tap **خريج** or **خريجة**, or type a demo ID: `s202220602` (a man) or `s202077581` (a woman).
2. Swipe, scroll, or tap a station in the top bar.
3. Tap the countdown to preview another day. The stations open from 21 March 2027.

| Command | What it does |
|---|---|
| `npm run dev` | Development server |
| `npm run build` | Production build |
| `npm run start` | Serves the production build |
| `npm run lint` | ESLint |

## How it fits together

```mermaid
flowchart LR
  data["src/data<br/>stations, graduates, seating, transport"] --> lib["src/lib<br/>today's station, seats, routes, card facts"]
  lib --> journey["components/journey<br/>top bar, cards, navigation"]
  lib --> world["components/world<br/>3D world and flat stadium plan"]
  journey <-->|"journey position"| world
```

The page and the 3D world share one number: how far along the journey you are. Swipes, buttons and the top bar all move that number, and the cards and camera follow it.

### Change the content without touching code

| To change | Edit |
|---|---|
| A date, a station's text or its rules | `src/data/stations.json` |
| A graduate | `src/data/mock_graduates.json` |
| A college's name, colour or number of graduates | `src/data/seating.json` |
| A car park, bus stop or bus line | `src/data/transport.json`, then run `scripts/board.py` (its first lines say how) |

To connect the real site, replace `loadGraduates` in `src/lib/graduates.ts` with a call to its API. Nothing else loads the graduate list.

### Where things are

| Path | What it holds |
|---|---|
| `src/data/` | All the content, as JSON |
| `src/lib/` | Logic without UI: `journey.ts` picks today's station, `time.ts` handles Riyadh time, `seating.ts` places the seats, `routes.ts` has the stadium routes, `facts.ts` decides what each card says |
| `src/components/journey/` | The page: welcome card, top bar, station cards, date control, swiping |
| `src/components/world/` | The 3D world: camera, welcome room, avatars, the two map transitions (`landingTransition.ts`, `gateTransition.ts`) and the flat plan (`StadiumMap2D.tsx`) |
| `src/components/world/layout.ts` | Where each scene stands and how the camera sees each station |
| `src/components/world/scenes/` | The scenes, such as the gown room, the walk to the gate and the procession |
| `src/components/world/buildings/` | Campus buildings 54, 57, 60 and 68 |
| `scripts/` | Builds the campus map data and the welcome room model |

More detail: [design plan](docs/PLAN.md), [colours](docs/COLORS.md), [translated brief](docs/PROJECT_CONTEXT.md) and the [original brief in Arabic](./هاكاثون%20حفل%20التخرج،%20رحلة%20الخريج.pdf).

## Deployment

Every push to `main` publishes the site to GitHub Pages through [`deploy-pages.yml`](.github/workflows/deploy-pages.yml). It is a static export with no server to run. In a fork, set **Settings → Pages → Source** to **GitHub Actions** first.

## Contributing

Work on a `feat/`, `fix/` or `docs/` branch and open a pull request into `main`. Never commit real graduate data or secrets.

## Team

Built at GradXThon, KFUPM's graduation ceremony hackathon, 6 to 8 December 2026, by [BaraaZino](https://github.com/BaraaZino), [A1maan](https://github.com/A1maan), [2moazA](https://github.com/2moazA) and [mar5-a](https://github.com/mar5-a).

The graduates are fictional and the dates are hypothetical, supplied by the organizers. Map data © [OpenStreetMap](https://www.openstreetmap.org/copyright) contributors.
