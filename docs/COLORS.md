# Colour decisions

Every colour that carries the brand comes from the **KFUPM Brand Guidelines v1.2 (June 2026)**: section 6 for colour, page 30 for the logo. These choices hold whatever the map looks like, and the new map should follow them.

## The palette

| Name | Hex | Where we use it |
|---|---|---|
| Turquoise | `#115f66` | The menu band, the page behind the world, the sky, signs and gates, stations you've passed in the world |
| Green | `#009767` | Buttons, the station you're viewing, your car parks and bus lines on the campus map |
| Beige | `#ece0c7` | Stations ahead in the menu, info boxes, the daytime haze |
| Sand | `#aa8c6d` | Stations you've passed in the menu, borders |
| Yellow | `#f0ba4f` | You and today: your name, your seat, today's station, where everyone gathers, focus rings |
| Blue | `#71b8d4` | The stadium stands and route, stage beams |
| Gray | `#adacad` | Car parks on the campus map |
| White, Black | `#ffffff`, `#000000` | Cards, text, the gown |

From the guide's web palette we also use Error `#de5e5e`, as a border and a dot next to the message. The message text itself stays dark, because the red is too light for small text.

Only two shades are not in the palette. Both are Turquoise mixed with black:

- `--deep` is text on white and beige.
- The night sky is the ceremony night.

Don't add any other colour to the interface.

## Text on a colour

The guide (page 54) allows only these pairs. Stick to them.

| Background | Text |
|---|---|
| Turquoise | White, Beige, Yellow |
| Green | White, Black |
| Beige | Turquoise, Green, Black |
| Sand | White |
| Yellow | Turquoise, Black |
| Blue | White, Turquoise, Black |
| Gray | White, Turquoise, Black |

## Three moods

| | Sky | Horizon and haze | Grass |
|---|---|---|---|
| Day, before the ceremony | Turquoise `#115f66` | Beige `#ece0c7` | `#3f9a5c` |
| Afternoon, getting there | Turquoise `#115f66` | Yellow `#f0ba4f` | `#3d9257` |
| Night, the ceremony | Deep turquoise `#082b2e` | Turquoise `#115f66` | `#173a33` |

Grass, trees, wood, tarmac, the running track, cars and guests' clothes keep their real colours: they are the campus, not the brand.

## The logo

The avatar wears the official symbol, traced from page 30 and kept in `SYMBOL` in `src/components/world/avatar.ts`. The gown is black, so it uses the negative version: a white octagon with the tower cut out. Don't redraw or recolour it (page 32).

## Colleges

Each college has `color` and `satin` in `src/data/seating.json`. Both hold the official college colour from the guide.

| College | Colour |
|---|---|
| CEP Engineering and Physics | `#f58220` |
| CCM Computing and Mathematics | `#6bbdbe` |
| KBS Business | `#004a81` |
| CDB Design and Built Environment | `#8d5035` |
| CCH Chemicals and Materials | `#f0ba4f` |
| CPG Petroleum and Geosciences | `#a31f34` |

The guide says a college colour is an accent and two colleges' colours shouldn't share one design. We follow that everywhere except the seating map. There all the colleges appear together, because finding your own block is the point.

- **Men:** white thobe, black bisht edged in yellow, a stole in the college colour, white ghutra and black agal.
- **Women:** black gown, black hijab and cap with a yellow tassel, a stole in the college colour.
- The diploma is rolled and tied in yellow. Graduates hold it at station 1's celebration, and after they have been on the stage.
- Gown colour shows the college, not honours. The data has no honours field, so we don't show honours.

Never rely on college colour alone:

- Chemicals is the same yellow as "you", so your seat also gets a beam of light.
- Brown and dark red look alike to some colour-blind people, so name the college in text.

## Using this in code

- Page colours are in `src/app/globals.css`. Use the variables there, never hex values.
- Colours in the world come from `BRAND` and `COLORS` in `src/components/world/kit.tsx`. Don't type new hex values into scenes.
- The campus map's colours are in `INK` in `src/components/world/campusMap.ts`: beige paper and quiet shades of the palette, the same for men and women.
- Real buildings are in `src/components/world/buildings/`, one file each, with their stone and glass colours at the top.
- The gown room at station 3 is lit like the ceremony night: deep turquoise walls, a near-black floor, dark turquoise lockers fading into the dark, yellow brass and warm spotlights. Only your own locker is lit, sand and beige inside. Its colours are mixes of `BRAND` at the top of `src/components/world/scenes/GownRoom.tsx`. The college colour appears only on your own stole, so it stays yours.
- Sky, haze, light and grass are in `Atmosphere.tsx`. Each phase's `--sky` must match its `top` there.
- `graduateModel(gender, satinOf(profile), diploma)` in `src/components/world/avatar.ts` draws a graduate in their college's stole. It is the avatar at station 1 in fewer triangles, so every graduate in the world looks the same.
- `purple`, `lilac` and `gold` in `COLORS` are old names. They now hold Turquoise, Sand and Yellow.
