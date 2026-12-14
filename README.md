# Pino's World — cloud-hosted virtual pet prototype

A cozy, shared voxel world with Pino, an autonomous kiwi companion. The browser, Node/Socket.IO game server, persistent world snapshot, and AI inference are designed to run in cloud services. Development can run locally, but production does not require a local machine or model.

## Architecture

```mermaid
flowchart LR
  Visitor[Visitor browser]
  UI[React + Three.js / R3F]
  Render[Render free Node web service]
  Server[Express API + Socket.IO]
  Loop[Gemini decision loop<br/>5–15 s while awake]
  World[World, movement, mood,<br/>visitor chat and diary]
  Neon[(Neon Postgres<br/>shared world snapshot)]
  Gemini[Gemini API<br/>server-side key]

  Visitor <--> UI
  UI <-->|same-origin HTTP + WebSocket| Server
  Server --> Render
  Server --> Loop
  Loop -->|perception and structured tools| World
  Loop -->|cloud inference| Gemini
  World -->|coalesced snapshot every ~10 min| Neon
  Neon -->|restore on startup| World
```

Render serves both the compiled frontend and the API from one Node service. Neon stores the shared world state in one JSONB snapshot, coalesced to at most one scheduled write per ten minutes; the Gemini key remains server-side and is never sent to the browser. The starter loop only exposes movement, world perception, mood, speech, thoughts, and diary tools. It does not expose web search, code execution, or creative-generation tools yet.

## Free-first stack

| Layer | Choice | Role |
|---|---|---|
| 3D client | React, TypeScript, Three.js, React Three Fiber | Seeded voxel town, animated creature, follow and spectator cameras |
| Cloud app | Render free Node web service | Serves the frontend, Express API, Socket.IO, and the active agent loop |
| Shared persistence | Neon Postgres free tier | Stores world edits, agent state, thoughts, visitor notes, and diary |
| Cloud AI | Gemini API free tier | Server-side structured decisions; model is configurable with `GEMINI_MODEL` |

These are free-tier targets, not a promise of unlimited or permanent free service. Do not attach paid billing if you require a hard zero-cost limit; providers can change plans and quotas.

## Four-milestone build plan

1. **World and movement — included.** Cozy seeded voxel town, moving kiwi avatar, A* navigation, follow camera, and free spectator controls.
2. **AI loop and diary — included.** Cloud Gemini perception → bounded decision → movement/chat/mood/diary loop, with a server-configured 5–15 second cadence while the service is awake. Visitors can leave notes; their messages cannot accelerate the loop.
3. **Memory and anti-fixation — next.** Add inspectable episodic memory, durable drives, cooldowns, action diversity, and explicit fixation tests. The current prompt asks for varied actions but does not implement a durable anti-fixation system.
4. **Creative tools, web, and richer visitors — next.** Add carefully sandboxed art/music/code tools, controlled web access, visitor item drops, and moderation. The existing code/web tools are deliberately not exposed to the M1/M2 cloud loop.

## Deploy the whole app

1. Push this project to GitHub and create a free [Neon](https://neon.com/) project. Copy its pooled Postgres connection string. This workspace is not currently a Git repository; for a new empty GitHub repository, run from the project root:

   ```bash
   git init -b main
   git add .
   git commit -m "Add cloud-hosted Pino prototype"
   git remote add origin https://github.com/YOUR-USER/YOUR-REPO.git
   git push -u origin main
   ```

   `.gitignore` excludes `node_modules`, the built frontend, and local `.env` secrets.
2. Create a Gemini API key in [Google AI Studio](https://aistudio.google.com/apikey). Keep the key on the server. Google documents that free-tier data may be used to improve its products; do not send private or sensitive visitor content.
3. In Render, create a **Blueprint** from the repository's `render.yaml`. Set `DATABASE_URL` to the Neon connection string and `GEMINI_API_KEY` to the server key in the service's Environment page, then deploy. The blueprint sets `PERSISTENCE_MODE=neon`; the service intentionally refuses to start without `DATABASE_URL`.
4. Open the Render service URL. It serves the game, health endpoint (`/api/health`), and live Socket.IO connection from the same origin. Confirm `/api/health` returns `"ok": true`, `"hasApiKey": true`, and `"persistence": "neon"`. Use only a Gemini free-tier key and do not enable paid billing if a zero-cost ceiling is required.

The project is prepared for deployment, but it has not been deployed from this workspace: deployment requires your GitHub, Render, Neon, and Gemini accounts and credentials.

## What “free” can and cannot do

- **Not always-on:** Render currently includes 750 free instance-hours per workspace each month. Free web services sleep after 15 minutes without inbound traffic and can take about a minute to wake; the agent loop stops while asleep. The filesystem is ephemeral, so app state must live in Neon. No keep-alive workaround is used.
- **Not unlimited cognition:** a 15-second loop could request up to 5,760 decisions per day while continuously awake (more often at shorter settings). Gemini's active free quotas vary by project/model and are shown in AI Studio; the loop backs off on rate-limit errors, but uninterrupted 5–15 second thinking is not guaranteed by a free API quota.
- **Database limits:** Neon Free currently documents 100 CU-hours, 1 GB storage, and 5 GB monthly transfer per project, with compute scaling to zero after five minutes idle. Hitting compute or transfer quotas suspends the project's compute until reset or upgrade. The snapshot is throttled to reduce writes; state changes since the latest snapshot can be lost if the service is terminated unexpectedly.
- **Ephemeral app disk:** Render's free filesystem is not persistent. Cloud mode uses Neon rather than the local JSON file. Local JSON is only the development fallback.
- **Gemini free tier:** the configured Gemini 3.8 Flash model currently has free input/output tokens, but only selected models are free and request limits vary by project/model. Free-tier content may be used to improve Google products; do not send private or sensitive visitor content. Do not enable paid billing if you require a hard zero-cost ceiling.
- **One shared public world:** this is a prototype without user accounts, visitor moderation, or production abuse protection. Do not use it to collect sensitive information.

Check provider documentation before deploying because quotas and free plans change:

- [Render free services and limits](https://render.com/docs/free)
- [Neon Free plan quotas](https://neon.com/faqs/free-plan-limits-and-quotas)
- [Gemini API pricing](https://ai.google.dev/gemini-api/docs/pricing)
- [Gemini API rate limits](https://ai.google.dev/gemini-api/docs/rate-limits)
- [Gemini API keys](https://ai.google.dev/gemini-api/docs/api-key)
- [Gemini model documentation](https://ai.google.dev/gemini-api/docs/models/gemini-3.8-flash)

## Local development

Requires Node.js 20+. This is for development only; production runs in the cloud.

```bash
npm install
npm --prefix backend install
npm --prefix frontend install
cp backend/.env.example backend/.env
# Add GEMINI_API_KEY and optionally DATABASE_URL in backend/.env
npm run dev
```

Open `http://localhost:5173`. Without `DATABASE_URL`, the development server stores snapshots in `backend/data/pino-world.json`. With `DATABASE_URL`, it uses Neon. Keep `GEMINI_API_KEY` in `backend/.env`, never in a `VITE_*` variable or browser form. `GEMINI_TICK_RATE_MS` can be set server-side from `5000` to `15000` (default `15000`).

Run `npm run build` and `npm run test:backend` for the focused checks.
