# Architecture

```
packages/shared   Domain types, Zod schemas and the API contract. Used by both apps.
apps/server       Fastify API, SQLite storage, render queue, AI providers, FFmpeg engine.
apps/web          React app. In production the server serves its build.
```

## From idea to video

1. **Script.** `services/scripts.ts` builds the prompt and asks the chosen model for structured output.
   `ai/` hides the differences between providers.
2. **Edit.** A project is one JSON document holding the lines and the look. The web app saves it as you type.
3. **Render.** `services/renders.ts` takes a snapshot of the project and queues it. Then, per job:
   - **Voices:** each line is synthesised, with a disk cache keyed by provider, voice and text.
   - **Captions:** `video/wordTimings.ts` estimates when each word is spoken from its length and the pauses.
   - **Video:** `video/timeline.ts` plans the scene as plain data and `video/render.ts` turns it into FFmpeg commands.
4. **Watch.** Progress reaches the browser over server-sent events.

The queue is in the database, so work that was interrupted by a restart continues afterwards. A job
that takes the server down twice is marked as failed.

## Bringing a character in

- **Image.** `services/assets.ts` stores the upload and notes whether it is already see-through. If not,
  `ai/cutout` erases an even backdrop, starting from the edges. The result is a new file, so the
  original is there to go back to while the form is open. Files that no character uses are deleted
  after a day.
- **Voice.** An uploaded sample is the only way to give a character a voice. It is trimmed, cleaned and
  levelled when it arrives. `services/characters.ts` clones it with the chosen voice provider, on
  request or just before the first render.

## Server layout

| Folder      | Responsibility                                                     |
| ----------- | ------------------------------------------------------------------ |
| `routes/`   | HTTP only: validate, call a service, shape the response            |
| `services/` | The rules of the product. No HTTP and no vendor details            |
| `ai/`       | One client per wire format, behind the interfaces in `ai/types.ts` |
| `video/`    | Captions, timeline, effects and FFmpeg, behind `services/media.ts` |
| `db/`       | Migrations and a small typed document store on `node:sqlite`       |
| `lib/`      | Errors, encryption, validation, auth                               |

Tests replace `AiRegistry`, `CutoutEngine` and `MediaEngine`, so the API can be tested without a network or FFmpeg.

## Common changes

**Add an AI provider.** Add an entry to `ai/catalog.ts` and its client to `ai/index.ts`. The settings page is generated from the
catalog, so the web app needs no change.

**Add a caption style.** Add it to `captionStyleSchema` in `packages/shared`, draw it in
`video/captionStyles.ts`, and add its preview to the stage in the web app.

**Change stored data.** Documents are read as they were written. When you add a field, give it a value
in a new migration in `db/database.ts`. Never edit an existing migration.

## Storage

Everything lives in `storage/`, or in `STORAGE_DIR`. Back up the whole folder to keep everything,
including `secret.key`: without it the saved provider keys can't be read.
