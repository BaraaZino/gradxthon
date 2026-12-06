# رحلة الخريج | Graduate Journey

A responsive Arabic-first graduation portal prototype for the Graduate Journey hackathon (6–8 December 2026). Built for a four-person team.

## Start here

Requirements: Node.js 20.9 or newer and npm.

```bash
npm install
npm run dev
```

Open http://localhost:3000. The project uses Next.js App Router, TypeScript, Tailwind CSS, Framer Motion, and Three.js with React Three Fiber/Drei available for interactive 3D work. The current prototype is RTL and responsive, with an interactive 11-station journey selector. Check `docs/PROJECT_CONTEXT.md` for the translated brief, scope, team plan, and handoff notes.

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

## Source brief

The original Arabic hackathon brief is preserved at [`هاكاثون حفل التخرج، رحلة الخريج.pdf`](./هاكاثون%20حفل%20التخرج،%20رحلة%20الخريج.pdf).
