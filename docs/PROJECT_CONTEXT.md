# Project context: Graduate Journey

## Source and goal

The source of truth is the attached Arabic brief, `هاكاثون حفل التخرج، رحلة الخريج.pdf` (10 pages). The hackathon is dated 6–8 December 2026. The goal is a working Arabic-first prototype of the graduate-facing guidance journey for the university graduation ceremony, from graduation eligibility through post-ceremony guidance.

## Product scope

The brief describes four portal areas; only the **Guided Journey** is in scope for the hackathon. The dean's administration dashboard, guest journey, and graduate profile/benefits area are out of scope.

The journey has 11 stations:

1. Graduation status
2. Gown date
3. Gown pickup
4. Invitations
5. Rehearsal
6. Parking
7. Buses
8. Route to the gate
9. Seating
10. Certificate
11. After the ceremony

The graduate should enter gender, college, and academic degree once. Show only relevant dates and instructions, open at the station relevant to the selected date, and allow changing the date. Each station should say what to do now, what to prepare, and the next date.

## Seating experience

Minimum: a clear 2D stadium map. A 3D stadium is an enhancement. Graduates do not choose their seats; highlight the preassigned college area in front of the stage. Show the graduate's route from the entrance to the procession start and their seat, animate the procession to the stage, then show the return route. Three.js is required only if implementing the 3D option.

## Experience and judging priorities

- Let graduates move between stations by swipe/scroll and direct selection.
- Make the current station, progress, countdown, graduate name, and college visible.
- Make stadium map zoom/rotation and procession simulation responsive.
- Keep interactions immediate and support phone and desktop layouts.
- Use purposeful transitions and celebration moments, respecting reduced-motion preferences.
- Judging weights: user experience 30%, interface/motion 20%, device support 15%, creativity 15%, system design 10%, code quality 10%.

## Team of four: suggested ownership

Adjust owners together at kickoff; these are workstreams, not assigned people.

1. **Journey UI and accessibility** — station navigation, progress, onboarding/profile input, responsive RTL layout.
2. **Station content and personalization** — typed data model, Arabic station instructions, date-based current station, demo profiles.
3. **Stadium and procession** — 2D map baseline, assigned college seating, entrance/stage route; coordinate if attempting 3D.
4. **Integration and delivery** — shared components/design tokens, interaction polish, device checks, deployment/demo narrative, PR integration.

Agree on shared data types and component contracts before parallel implementation. Keep pull requests small and review each other's changes.

## Technology and repo conventions

- Next.js App Router + React + TypeScript.
- Arabic-first, RTL, mobile-responsive.
- Tailwind CSS is installed; the current visual prototype uses CSS tokens in `src/app/globals.css`.
- Framer Motion is available for transitions.
- Three.js, React Three Fiber, and Drei are installed for a possible 3D map. Prefer the 2D minimum if time is tight.
- Lucide React is available for icons.
- Do not put real graduate personal information, credentials, or `.env` files in Git.

## Current baseline

The landing page is a visual, interactive shell with the 11 stations, progress indicator, countdown/event placeholders, and seating teaser. It is not connected to the provided team data yet. The brief says teams receive sample graduate data, Arabic ceremony content, seating assignments, stadium images, and procession order separately; those assets are not in this folder. Integrate them when the team receives them and keep data configurable rather than hard-coded into UI components.
