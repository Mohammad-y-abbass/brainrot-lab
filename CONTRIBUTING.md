# Contributing

Thanks for helping. Bug fixes, new providers, caption styles and translations are all welcome. For
anything large, open an issue first so we can agree on the approach.

## Set up

You need Node.js 22.13 or newer, pnpm (`corepack enable`) and FFmpeg.

```bash
pnpm install
pnpm dev
```

Open http://localhost:5173. The API runs on port 3000 and the web app proxies to it. To work on the
interface without a server, run `VITE_MOCK=1 pnpm --filter @brainrot-lab/web dev`.

## Before you open a pull request

```bash
pnpm check
```

This runs the linter, the type checker and every test. Tests never call real AI services.

## House rules

- [docs/architecture.md](docs/architecture.md) explains where things live.
- The API contract is in `packages/shared`. Change it there first, and both sides will tell you what broke.
- Validate at the edges with Zod, then trust the types. No `any`.
- Throw `AppError` for anything a user can act on, and say what to do next.
- Never put a key, or a URL that contains one, in an error or a log.
- [apps/web/DESIGN.md](apps/web/DESIGN.md) has the colours, type and layout rules for the interface.
- Interface text is plain, specific and in sentence case.
- Only add media you made yourself or that is licensed for redistribution. Don't add characters, voices
  or footage that belong to someone else. The README screenshots are the only exception.
