# Build plan

Deadline: 8 December 2026. One plan for phone and desktop, because it is one page with two layouts.

## The idea

One 3D world, one line, 11 stations. Scrolling lifts the camera out of one scene, glides along the line and drops into the next. The sky goes from bright day, to warm afternoon, to the petrol and gold of ceremony night. Colour choices are in `docs/COLORS.md`.

## Screen layout

| | Phone | Desktop |
|---|---|---|
| Top bar | Small chevrons, current station opens into a ribbon with its number and name | Same bar, with every station's name showing |
| Scene | Top half | Whole screen |
| Station card | Bottom half, within thumb reach | Right side |

**The top bar is the main navigation.** It points left because the site reads right to left. Chevrons behind you are filled, the ones ahead are pale, and today's station is gold. Tap a chevron to fly there; tap the ribbon to see all stations by name.

## Flow

1. Enter a student ID. Every station stays locked until the ID is found.
2. The first time, the site flies to station 1 at building 57. Confetti falls once the camera arrives, and the graduate's avatar, as tall as everyone else in the world, celebrates beside the list with their name.
3. Station 1 shows the graduate's own record and asks them to confirm attendance. Confirming celebrates again.
4. Scroll, swipe or tap to move. Drag the scene to rotate it. Today's station in Riyadh time is gold in the top bar. The rule is in `src/lib/journey.ts`.
5. The graduate is remembered on the device, so the next visit opens on today's station, or on the one the link names.
6. The date control previews any day. Without it, no station is open before 21 March 2027.

## Scenes

| Scene | Stations | What moves | Personal detail |
|---|---|---|---|
| Building 57 | 1 | The list ticks your name, and your avatar celebrates | Name, college, degree, major, attendance |
| Buildings 54 and 68 | 2, 3 | | Pickup day, and your pickup building: 54 for men, 68 for women |
| Gown room, inside 54 or 68 | 3 | When the camera arrives, the doors slide open and it walks in through a flash of the room's light, up to one giant open locker that holds your whole outfit, each piece with a brass name tag. Tap a piece, in the locker or in the card's list, and the camera moves in close; tap it again or press "رجوع" to see the whole locker. The view inside is fixed. "اخرج من الغرفة" walks back out, and "ادخل غرفة الاستلام" goes back in. Leaving the station from inside jumps you out | Your name and college on the locker's plate, your college's stole, and five pieces for your gender, each with one line and whether the university gives it or you bring it. They are in `wardrobe` in `src/data/stations.json`. Shoes are not in the locker; the dress code under "الزي المعتمد" still names them |
| Envelope | 4 | Invitations rise out | Number of invitations |
| Stadium, rehearsal | 5 | A small group practises the march | |
| Campus map | 6, 7 | Bus lines run along the real roads. Drag, pinch or use the buttons to move and zoom | Your car parks, your bus stops |
| Building 54 to East Gate | 8 | Seamless zoom and 3D rise out of the flat map; graduates emerge from inside Building 54, walk past closed Building 60, cross Schools Rd beside the KFUPM Main Gate, and enter East Gate (3) | Gathering hall, gate |
| Stadium, ceremony | 9 to 11 | Crowd, tap/hover college names, procession passing in front of the stage, gates 1–4 & perimeter sidewalk, lights, confetti | Zone, seat, march order, exit |

## Cut

Real photos, voice lines, "game over" screen.

## Next, in order

1. **Feel:** try the prototype on real phones and tune the camera.
2. **Scenes:** one person per file in `src/components/world/scenes/`, so nobody edits the same file.
3. **2D fallback:** a flat stadium map for devices that can't run the 3D.
4. **Extra idea:** send family your seating area, their gate and where to meet.
5. **Delivery:** live link, README, remove unused packages, test on a mid-range phone.
