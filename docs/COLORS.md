# Colour decisions

These choices hold whatever the map looks like. The new map should follow them.

## The look

KFUPM colours in a bright toy world. It should look like a celebration, not a satellite photo.

- **Grass, not sand.** The ground is bright green in every phase.
- **Round leafy trees, not palms.**
- **Strong colours.** Buses, the track and the stands are saturated. If something looks beige or washed out, change it.
- **Calmer cars.** Other cars use softer, real paint colours, so your gold car stands out.
- **Realism goes in the details:** signs, building numbers, gowns, college flags and the stage.

## What each colour means

| Colour | Hex | Job |
|---|---|---|
| Green | `#008540` | Buttons, the station you're viewing, your parking space |
| Petrol | `#003e51`, `#0b5c6e` | Signs, gates, stations you've passed |
| Gold | `#ffd23f` | You and today: your name, your seat, today's station |
| Night petrol | `#002a37` | Ceremony night |

Green and petrol are from the [university's brand guide](https://mediacenter.kfupm.edu.sa/documents/14/Guideline_v3.pdf). The guide's gold is `#dac961`; ours is brighter because the official one looks dull on grass. Never use gold for text on white.

## Three moods

| | Sky | Horizon | Grass |
|---|---|---|---|
| Day, before the ceremony | `#6fd0ea` | `#d3f3f6` | `#62bf45` |
| Afternoon, getting there | `#68cce8` | `#ffdf9a` | `#6dba3c` |
| Night, the ceremony | `#002c3d` | `#0b8391` | `#1b8a55` |

## Colleges

Each college has two colours in `src/data/seating.json`. `color` is the [official one](https://mediacenter.kfupm.edu.sa/documents/26/Colleges_colors.pdf), for seats and flags. `satin` is the fabric on the gown, matched by eye to ceremony photos.

| College | `color` | `satin` |
|---|---|---|
| CEP Engineering and Physics | `#fc4d0f` | `#f2762f` |
| CCM Computing and Mathematics | `#97a5b9` | `#cfd5dc` |
| KBS Business | `#00497a` | `#1f5fa8` |
| CDB Design and Built Environment | `#674838` | `#7a5642` |
| CCH Chemicals and Materials | `#ffb92a` | `#e3cf7a` |
| CPG Petroleum and Geosciences | `#981b32` | `#a3243c` |

- **Men:** black bisht, college satin on the shoulders and sleeves, gold trim, white ghutra.
- **Women:** black gown and cap, gold tassel, a wide hood in the college satin.
- Gown colour shows the college, not honours. The data has no honours field, so we don't show honours.
- The brown and dark red satins still need checking against a photo of the real gown.

Never rely on college colour alone:

- Chemicals amber is close to our gold, so your seat also gets a beam of light.
- Brown and dark red look alike to some colour-blind people, so name the college in text.

## Using this in the new map

- Take colours from `COLORS` and `CAR_COLORS` in `src/components/world/kit.tsx`. Don't type new hex values into scenes.
- Real buildings are in `src/components/world/buildings/`, one file each, with their stone and glass colours at the top.
- `Tree` replaces `Palm`. `Greenery.tsx` scatters trees and keeps them off the places and the line in `layout.ts`.
- `graduateModel(gender, satinOf(profile))` draws a graduate in their college's gown.
- Page colours are in `src/app/globals.css`. Sky, light and grass are in `Atmosphere.tsx`. Each phase's `--sky` must match its `top` there.
- `purple` and `lilac` in `COLORS` are old names that now hold petrol and warm sand. Rename them once the new map is merged.
