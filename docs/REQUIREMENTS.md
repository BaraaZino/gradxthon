# Graduate Journey: track requirements (Class 57)

This is the reference for what the hackathon asks for and how the real ceremony works. It combines three sources from the organisers (KFUPM Student Council, December 2026):

| Source | What it is |
|---|---|
| `ملف المسار - رحلة الخريج الرقمية.pdf` | The track brief, the same file as `هاكاثون حفل التخرج، رحلة الخريج.pdf`. Summarised in [PROJECT_CONTEXT.md](PROJECT_CONTEXT.md). |
| `دليل المسار التقني.pdf` | The 24-page technical-track guide: judging, seating, procession, data fields, stations, gates, parking and buses. |
| `مرفقات المسار التقني.zip` | The track pack: the data files, the guide and the maps listed below. |

Everything in the pack is made up for the hackathon. Names, numbers and dates are invented; the maps and plans come from the Class 55 and Class 56 ceremonies, and some details may change for Class 57.

## Contents of the track pack

| Folder | File | What it shows | Use it for |
|---|---|---|---|
| `1 البيانات` | `stations.json` | The 11 stations, their dates and their content | The whole journey |
| | `mock_graduates.json` | 151 made-up graduates | Personalising each station |
| `2 الاستاد والجلوس` | `مخطط الجلوس.pdf` | Seating plan V5 for graduates on the field | The seating station; highlighting the college zone |
| | `خريطة بوابات الاستاد.png` | The four stadium gates, two exits and nearby parking | Gates and the route to the gate |
| | `صورة الاستاد ليلة حفل الدفعة 55.png` | The stadium at night during the Class 55 ceremony | Visual reference for the 3D stadium |
| | `رابط مقطع حفل الدفعة 55.txt` | Link to the Class 55 ceremony video | Visual reference |
| `3 المسيرة` | `مسار المسيرة.jpg` | The procession route from start to exit | The procession simulation |
| | `اصطفاف الخريجين.jpg`, `اصطفاف الخريجات.jpg` | Line-up order of colleges for men and women | Where the graduate walks in the line |
| `4 الوصول يوم الحفل` | `خطة دخول المركبات.jpg`, `خطة خروج المركبات.jpg` | How cars enter and leave on ceremony day | Parking and arrival |
| | `خطة الحافلات للدفعة 56.pdf` | The Class 56 bus plan | The buses station |

## Deliverables and technology

1. Upload the project to a well-organised GitHub repository and share it with the judges.
2. Publish a live link that works on phone, tablet and desktop, not only on the team's own machines.
3. The suggested website stack is Next.js or Django. **Three.js is required for the 3D design.**

Judges look at the repository and the live site together.

## Judging

| # | Criterion | Weight | Question the judges ask |
|---|---|---|---|
| 1 | User experience | 30% | Does the graduate find what they need at each station without asking anyone? |
| 2 | Interface and motion | 20% | Does the journey look beautiful and consistent, and does motion help understanding? |
| 3 | Devices and performance | 15% | Does the site run well on phone, tablet and desktop? |
| 4 | Creativity | 15% | Did the team add a new idea that brings real value to the graduate? |
| 5 | System design | 10% | Is the project built so it could be connected to the real site? |
| 6 | Code quality and documentation | 10% | Can another developer run, understand and change the project? |

### 1. User experience (30%)

Measures how clear the journey is, how easily the graduate reaches the information and services at each station, and how complete and well organised the station content is.

- **High score:** a first-time user knows where they are and what to do within seconds.
- **Low score:** the graduate has to read everything to find what applies to them, as with the old messages and emails.
- Each station shows only what the graduate needs at that step.
- The journey opens on the station whose dates contain today's date, in Riyadh time.
- Each station states the next step clearly, without searching through long text.
- Moving forwards and backwards is simple, and the graduate always knows where they are in the journey.
- Measures such as the number of clicks or the time to reach information can be used as evidence.

### 2. Interface and motion (20%)

Measures visual quality: consistent colours and fonts, the design of elements and 3D models, and the quality of transitions and interactive motion.

- **High score:** the journey feels like a celebration, and the graduate can picture their seat and their path to the stage.
- **Low score:** static pages with a simple map added at the end.
- Most stations are animated, and the motion helps the graduate understand the step rather than only decorating it.
- The stadium is 2D or 3D, with 3D preferred: the stage at the front, graduates in the middle by college, guests in the stands, and the graduate's college clearly highlighted.
- Moving between stations is smooth, and the Arabic right-to-left layout is clean and consistent in lines and spacing.

### 3. Devices and performance (15%)

Measures how well the site works across desktops, tablets and phones: responsive layout, loading speed and smooth interaction, especially with 3D elements.

- **High score:** nothing breaks during the demo, and the phone experience is as good as the desktop one.
- **Low score:** the site works only on the team's computer.
- Published at a live link that works directly on phone, tablet and desktop.
- Loads fast on a mid-range phone with a slow connection.
- The stadium and motion stay smooth on phones, with a simpler fallback when 3D is too heavy for the device.
- No element breaks, overlaps or gets cut off on small screens.

### 4. Creativity (15%)

Measures new ideas or unusual ways of presenting information and delivering services, judged by quality of execution and real value to the graduate.

- **High score:** at least one idea the Student Council wants to add to the real site.
- **Low score:** the brief implemented literally with nothing added.
- Ideas can go beyond the brief: how motion works, the stadium's look, sharing the journey with family, a ceremony-day view, or something the organisers did not think of.
- An idea is judged by how well it is built and how useful it is, not by how unusual it is.

### 5. System design (10%)

Measures the technical structure: following the required technologies, how the mock data is organised, how easily it can be updated or swapped for real data, and whether the project could connect to other services.

- **High score:** changing a date or a college in the data file updates the site with no code change.
- **Low score:** content is written directly inside the pages.
- Stations, dates, colleges and seats are read from the supplied mock data. None of it is written into the code.
- A clear structure of pages, components and a data layer that another team could take over.
- Technical choices that support efficiency and growth, such as how data and 3D assets load, and caching where needed.

### 6. Code quality and documentation (10%)

Measures how clear, organised and easy to change the code is, with no unused code, and documentation that explains how to run the project.

- **High score:** a new developer runs the project and understands its parts within minutes.
- **Low score:** the project only runs with the team's help.
- Code is on GitHub in an organised repository shared with the judges.
- Organised files, clear names and no unused code.
- A README explains how to run the project step by step and introduces its main parts.

## Journey behaviour (from the brief)

- Only the graduate's guided journey is in scope. The admin dashboard, guest journey and graduate profile are out of scope.
- The graduate enters their gender, college and degree once. After that, each station shows only the dates and instructions that apply to them.
- The journey opens on the station that matches the current date, and the graduate can change the date.
- Each station says what to do now, what to prepare and the next date.
- Graduates can move between stations by swiping or scrolling and by picking a station directly.
- The current station, progress, countdown, the graduate's name and college stay visible.
- Transitions respect the reduced-motion setting.

## Key dates

All dates are invented for the hackathon and use the `Asia/Riyadh` timezone. They come from `stations.json` → `meta`.

| Event | When | Where |
|---|---|---|
| Gown pickup | Sun 4 Apr – Thu 8 Apr 2027. Men 8:30 AM–5:00 PM, women 9:00 AM–4:00 PM. Each graduate has an assigned day (`gown_pickup_date`). | Men: Building 54, room 004. Women: Building 68, room 1-002. |
| Rehearsal | Wed 14 Apr 2027, 8:30–10:30 PM | Stadium |
| Gathering | Thu 15 Apr 2027, before 5:00 PM | Men: Building 54. Women: Building 60. Both are near the East gate. |
| Guests | From 4:00 PM (the guide) or 5:00 PM (`stations.json`); guests must be inside by 7:00 PM | Guest gates, see below |
| Ceremony | Thu 15 Apr 2027, 8:00 PM | University sports stadium (Building 36) |

## The 11 stations

Each station in `stations.json` has these fields:

| Field | Meaning |
|---|---|
| `id`, `order`, `phase` | Station id, its position and its phase: before the ceremony (`قبل الحفل`), rehearsal and arrival (`البروفة والوصول`), or inside the stadium and after (`داخل الاستاد وبعده`) |
| `title`, `question` | The station's title and the question it answers |
| `opens_at`, `closes_at` | When the station opens and closes, Riyadh time |
| `summary`, `steps` | A short summary and a list of steps |
| `male`, `female` | Details that differ for men and women, such as a location, gathering point or exit; `null` when they are the same |
| `location`, `bring` | Where it happens and what to bring |
| `next_deadline` | `{label, at}`, the next important date; `null` on the last station |
| `links` | `{label, url}`. All URLs point to `example.com`; nothing real is sent. |
| `source` | Which past-ceremony document the content is based on |
| `note`, `rules`, `guests` | Only on some stations |

The journey links each graduate's own data to the station, for example `seat_zone` on the seating station and `gathering_point` on the gate station.

| # | id | Title | Question | Opens | Closes | Details that differ for men and women | Next deadline |
|---|---|---|---|---|---|---|---|
| 1 | `graduation-status` | حالة التخرج | هل أنا خريج؟ | 21 Mar 08:00 | 1 Apr 23:59 | None. Online: check you are on the list, confirm attendance, fill in the size and guests survey. | Confirm attendance by 1 Apr 23:59 |
| 2 | `gown-schedule` | موعد الزي | متى أستلم زيي؟ | 28 Mar 08:00 | 8 Apr 17:00 | Pickup hours: men 8:30 AM–5:00 PM, women 9:00 AM–4:00 PM | Last pickup day, 8 Apr 17:00 |
| 3 | `gown-pickup` | استلام الزي | أين أستلمه، وما موقعه؟ | 4 Apr 08:30 | 8 Apr 17:00 | Location, dress code and items not allowed. Bring your university ID. Not following the dress code means you cannot take part. | 8 Apr 17:00 |
| 4 | `invitations` | الدعوات | من أدعو، وكيف؟ | 1 Apr 08:00 | 15 Apr 19:00 | None. Two e-invites per graduate, one person each. Attending the rehearsal earns one extra invite. No entry without an invite, no children under 8, no non-graduating students. | Rehearsal, 14 Apr 20:30 |
| 5 | `rehearsal` | البروفة | متى وأين البروفة؟ | 11 Apr 08:00 | 14 Apr 22:00 | None | Ceremony day, 15 Apr 17:00 |
| 6 | `parking` | المواقف | أين أوقف سيارتي؟ | 14 Apr 08:00 | 15 Apr 20:00 | Men: P71. Women: P1 (for students living off campus). Disabled parking needs supporting documents; carts carry older guests from guest parking. | Gathering, 15 Apr 17:00 |
| 7 | `buses` | الحافلات | أين أركب الحافلة؟ | 15 Apr 12:00 | 15 Apr 17:00 | Men: station 303. Women: the university schools car park. | 15 Apr 17:00 |
| 8 | `gate` | الطريق إلى البوابة | من أين أمشي؟ | 15 Apr 15:00 | 15 Apr 19:00 | Both use the East gate (3). Has a `guests` block with guest gates and activities. Bring the full gown. | Ceremony start, 15 Apr 20:00 |
| 9 | `seating` | الجلوس | أين أجلس حسب كليتي؟ | 14 Apr 08:00 | 15 Apr 23:00 | None. Uses `seat_zone`, `seat_row` and `seat_number`. | 15 Apr 20:00 |
| 10 | `certificate` | الشهادة | كيف أصل للمنصة وأستلمها؟ | 15 Apr 20:00 | 15 Apr 22:30 | None. Uses `college_order_in_march`; the stage is at the west end of the field. | End of ceremony, 15 Apr 22:30 |
| 11 | `after` | بعد الحفل | كيف أخرج، وما التالي؟ | 15 Apr 22:00 | 30 Apr 23:59 | Men: graduates' exit. Women: female graduates' exit. Then meet family outside. | None |

All dates are in 2027. The station windows overlap, for example stations 2 and 3, and stations 6, 7, 8, 9 and 10 on 15 April. The journey needs a rule for which station to open when more than one is open.

**Dress code (station 3)**

- **Men:** white thobe; white ghutra or white shemagh with a black agal; the graduation bisht from the university; formal shoes. Not allowed: a red shemagh or any head covering that is not approved.
- **Women:** gown, cap and sash; a black hijab covering all the hair; a black abaya or a long, loose skirt or black trousers; black formal shoes. Not allowed: a coloured hijab, short, tight or coloured clothes under the gown, high heels, or carrying a bag.

**Guest activities (station 8):** from 5:00 PM behind the stadium there is a photo exhibition, a cultural exhibition, shops, food, a photo area, and competitions and prize draws.

## Seating

- **2,986** graduates sit on the field in front of the stage. Each college has a fixed zone, and graduates do not choose their seats.
- The **stage is at the west end** of the field, with official guests' seats in front of it. Graduates' rows run from there to the east end.
- Women sit in the **north** part of the field: bachelor's first, then graduate studies.
- Men fill the rest of the field, one college per block of rows, **from north to south**: Petroleum and Geosciences (CPG), Chemicals and Materials (CCH), Design and Built Environment (CDB), Business (KBS), Computing and Mathematics (CCM), Engineering and Physics (CEP).
- The **student entrance is on the east side**, and aisles run between the rows up to the seats.
- **Screens** are spread along the north and south edges of the seating area.

### Graduates by college and group (Class 56 numbers)

Use these counts to give the mock data realistic proportions and to size each college's zone in the stadium.

| Code | College | Men, bachelor's | Men, graduate studies | Women, bachelor's | Women, graduate studies | Total |
|---|---|---|---|---|---|---|
| CEP | كلية الهندسة والفيزياء | 352 | 272 | 71 | 35 | 730 |
| CCM | كلية الحوسبة والرياضيات | 430 | 176 | 101 | 102 | 809 |
| KBS | كلية إدارة الأعمال | 141 | 207 | 27 | 49 | 424 |
| CDB | كلية التصميم والبيئة المبنية | 32 | 305 | 3 | 68 | 408 |
| CCH | كلية الكيمياء والمواد | 146 | 131 | 58 | 72 | 407 |
| CPG | كلية البترول وعلوم الأرض | 96 | 69 | 25 | 18 | 208 |
| | **Total** | **1,197** | **1,160** | **285** | **344** | **2,986** |

## Procession

The procession starts at the **south-east corner** of the field and goes **counter-clockwise** around the seating area, passes in front of the stage, and leaves through the exit gate.

1. **Start:** graduates gather at the south-east end of the seating area.
2. The route goes north along the east side of the field.
3. It turns west along the north side, passing through the procession gate in the middle.
4. It goes south along the west side, past the stage, where graduates receive their certificates.
5. It returns east along the south side to the exit gate.

(The certificate station in `stations.json` says graduates return to their seats after receiving the certificate.)

### Line-up order

Graduates walk in three groups. Within each group, colleges go from the largest to the smallest. The line-up charts number the groups I, II and III in the order below.

| Order | I. Men, bachelor's and graduate studies (2,357) | II. Women, graduate studies (344) | III. Women, bachelor's (285) |
|---|---|---|---|
| 1 | CEP: 352 + 272 | CCM: 102 | CCM: 101 |
| 2 | CCM: 430 + 176 | CCH: 72 | CEP: 71 |
| 3 | KBS: 141 + 207 | CDB: 68 | CCH: 58 |
| 4 | CDB: 32 + 305 | KBS: 49 | KBS: 27 |
| 5 | CCH: 146 + 131 | CEP: 35 | CPG: 25 |
| 6 | CPG: 96 + 69 | CPG: 18 | CDB: 3 |
| Flags | Two male flag bearers per college. One carries the college flag and leads its bachelor's graduates; the other carries the graduate flag and leads its graduate-studies graduates. | One female flag bearer with the graduate flag at the very front. | One female flag bearer with the undergraduate flag at the very front. |

The order in `mock_graduates.json` (`college_order_in_march`) matches this table.

On the procession station, the graduate should see where their college is in the line, who walks ahead of them and behind them, and the route they take to the stage and back.

## Stadium visual references

There are no photos of the stadium from every angle, so build it from:

| Source | What it shows |
|---|---|
| [Class 55 ceremony video](https://www.youtube.com/watch?v=50VFrRLdrXE) | The stage, screens, lighting and how the procession moves in the stadium |
| Google Maps | The stadium's shape from above and the stands around it |
| University Instagram and X accounts | The stadium on ceremony night from different angles |
| `صورة الاستاد ليلة حفل الدفعة 55.png` | A wide stage with three large screens and lit side towers, laser beams and confetti, orange-lit stands on both sides, and dense rows of white chairs on the field |

## Graduate data (`mock_graduates.json`)

The file is a JSON array of 151 made-up graduates, spread across colleges and groups in the same proportions as Class 56. The site must read this file; changing a date or college in the file must update the journey with no code change.

| Field | Meaning | Example |
|---|---|---|
| `graduate_id` | Graduate's id in the file | `G57-0001` |
| `student_id` | University id (made up) | `s202077581` |
| `name` | Name | `رهف الخالدي` |
| `gender` | Gender | `أنثى` or `ذكر` |
| `college`, `college_code` | College name and code | `كلية الحوسبة والرياضيات`, `CCM` |
| `degree` | Degree | `بكالوريوس`, `ماجستير`, `دكتوراه` |
| `major` | Major | `الرياضيات` |
| `march_group` | Procession group | `الخريجون`, `الخريجات بكالوريوس`, `الخريجات دراسات عليا` |
| `college_order_in_march` | The college's position within its procession group | `1` |
| `seat_zone` | Seating zone: college code, then group | `CCM-FB` |
| `seat_row`, `seat_number` | Row and seat within the zone | `1`, `1` |
| `guest_tickets` | Number of guest tickets | `2` |
| `gown_pickup_date` | Gown pickup day | `2027-04-04` |
| `gown_pickup_location` | Gown pickup location | `مبنى 68، غرفة 1-002` |
| `rehearsal_date` | Rehearsal date | `2027-04-14` |
| `ceremony_date` | Ceremony date | `2027-04-15` |
| `gathering_point` | Where to gather on ceremony day | `مبنى 60` (listed in the guide, **missing from the file**) |
| `stadium_gate` | Stadium entry gate | `البوابة الشرقية (3)` |
| `stadium_exit` | Exit after the ceremony | `مخرج الخريجات` |

**Zone codes** follow `{college_code}-{M|F}{B|G}`: M = men, F = women, B = bachelor's, G = graduate studies (master's and doctorate). For example, `CEP-MG` is male graduate-studies graduates of Engineering and Physics.

**What the file contains**

- 119 men and 32 women.
- By college: CCM 41, CEP 38, CCH 21, CDB 21, KBS 20, CPG 10.
- By degree: 76 bachelor's, 57 master's, 18 doctorate.
- By procession group: 119 men, 15 women bachelor's, 17 women graduate studies.
- Every graduate uses the East gate (3). Exits follow gender.
- Gown pickup days are 4, 5 and 6 April 2027.
- `guest_tickets` is 2, 3 or 4, although the invitations station says two invites plus one extra for attending the rehearsal.
- Rows run 1–2 and seats 1–20 within each zone.

## Gates, exits, parking and buses

The stadium has four entry gates and two exits. Each group has its own gate. The gate assignment is made up for the hackathon, based on the stadium gates map and the Class 56 gathering points.

| Gate or exit | Position on the gates map | Used by |
|---|---|---|
| East gate (3) | Bottom right, between Buildings 54 and 60 | Graduates, after gathering |
| West gate (1) | Top left | Families |
| North gate (2) | Top right | Individual guests |
| South gate (4) | Bottom, opposite parking 60 | Guests with disabilities |
| Men's exit (`مخرج الخريجين`) | Left side of the stadium | Male graduates, after the ceremony |
| Women's exit (`مخرج الخريجات`) | Right side of the stadium | Female graduates, after the ceremony |

The university's own gates (1, 2, 3 and 5), used in the vehicle plans, are different from the four stadium gates.

### Parking

On ceremony day the university provides 8,043 parking spaces split by group, plus 1,150 extra spaces. University security directs each group to its parking. The nearest car parks to the stadium are 54, 59 and 60.

| Group | Car parks | Spaces |
|---|---|---|
| VVIP | VVIP | 172 |
| Senior guests, people with disabilities, deans and department heads | VIP | 827 |
| Female students living off campus | P1 | 500 |
| Male students living off campus | P71 | 1,170 |
| Faculty and staff | P2-1 | 100 |
| Guests | P2-2, P8, P9, P10, P42, P59, P64, P72, P73, P81 | 5,274 |
| Extra | P74 | 1,150 |

### Bus lines (Class 56 plan)

1. Student buses from station 303.
2. Buses from the family car parks.
3. Buses from the student and individual-visitor car parks.
4. Buses from the faculty car parks.
5. Buses from the female students' car parks (the university schools car park).
6. Buses from the embassy car parks, for families only.

Shuttle buses run from student housing between 3:00 and 5:00 PM on ceremony day.

## Data gaps and contradictions

- `gathering_point` is listed in the guide but missing from every record in `mock_graduates.json`. Derive it from gender (men: Building 54, women: Building 60) or add it to the data.
- Guest arrival is 4:00 PM in the guide and 5:00 PM in `stations.json`.
- `guest_tickets` goes up to 4, while the invitations station describes two invites plus one extra for attending the rehearsal.
- Station windows overlap, so the "open on today's station" rule needs a tie-breaker, for example the open station with the highest `order`.
- The existing home page hard-codes the station list and shows the ceremony as 8 December 2026 at "the main stadium". The real data says 15 April 2027 at Building 36.
