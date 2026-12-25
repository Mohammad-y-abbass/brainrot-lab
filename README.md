<p align="center"><img src="apps/web/public/logo.svg" alt="" width="140"></p>
<h1 align="center">Brainrot Lab</h1>
<p align="center"><strong>Type an idea. Your characters argue about it over gameplay.</strong></p>

Brainrot Lab writes the dialogue, gives every character a voice, times the captions to each word and
renders a finished video. Or write every line yourself. It runs on your own computer, with your own
keys for the AI services you like.

![The editor: the script as speech bubbles, a live preview and caption styles](docs/images/script-editor.png)

![Four moments from a finished video: characters talking over gameplay with word-by-word captions](docs/images/finished-video.jpg)

## What it does

- **Writes scripts** from an idea, an article or your notes, in any language your model speaks. Then
  rewrite a single line, continue the scene, or translate the whole video into a copy.
- **Gives you a real editor.** Lines are speech bubbles. Drag them around, change the speaker, mark the
  punchline, undo anything. Paste a script you already have.
- **Voices every character** from a voice sample you upload.
- **Captions word by word** in six styles, and exports SRT and VTT files.
- **Renders vertical, square or wide** with zooms, shakes and talking mouths.
- **Works in batches.** Paste twenty ideas, come back to twenty videos.
- **Helps you publish** with titles, a description and hashtags.
- **Runs on your material.** Upload a character image, your gameplay footage and a voice sample. The
  plain background is cut out of the image, and the voice is cleaned up and cloned.

## Quick start

You need [Node.js](https://nodejs.org) 22.13 or newer, [pnpm](https://pnpm.io/installation) and
[FFmpeg](https://ffmpeg.org/download.html).

```bash
git clone https://github.com/Mohammad-y-abbass/brainrot-lab.git
cd brainrot-lab
pnpm install
pnpm build
pnpm start
```

Open http://localhost:3000 and follow the short setup. You need a voice service, a character
and a gameplay clip to make your first video.

![The home page: type an idea, pick the cast and write the script](docs/images/home-page.png)

### With Docker

From the cloned folder:

```bash
docker compose up --build
```

## Bring your own AI

Add providers under **Settings**. Keys are encrypted and never sent back to the browser.

|             | Works with                         |
| ----------- | ---------------------------------- |
| **Scripts** | Claude, Gemini, OpenAI, OpenRouter |
| **Voices**  | Fish Audio, ElevenLabs             |

Each provider lists the models your key can use. Pick one under its name in the settings, and switch
whenever you like. The providers charge you directly, so check their prices and free plans first.

## Your data

Uploads, finished videos, the database and the encryption key all live in the `storage` folder on your
computer, or in the `data` volume with Docker. Copy it to back everything up, and keep the copy
private: anyone who has it can read your keys. Text and voice samples are sent only to the providers
you connect.

## Use it from other devices

Brainrot Lab only accepts connections from your own computer until you set a password:

```bash
HOST=0.0.0.0 BRAINROT_LAB_PASSWORD="a long password" pnpm start
```

With Docker, put `BRAINROT_LAB_BIND=0.0.0.0` and `BRAINROT_LAB_PASSWORD` in a `.env` file instead.

Put it behind HTTPS if it leaves your home network. All options are in [.env.example](.env.example),
and [SECURITY.md](SECURITY.md) explains what is protected and what isn't.

## Use it responsibly

Only clone voices with the speaker's permission, and only use characters and footage you have the
rights to. Label AI-made videos where the platform or the law asks for it.

The characters and gameplay in the screenshots belong to their owners, who are not connected to this
project. They are examples of what you can upload and do not come with Brainrot Lab.

## Contributing

`pnpm dev` starts everything with live reload. See [CONTRIBUTING.md](CONTRIBUTING.md) and
[docs/architecture.md](docs/architecture.md).

## License

[MIT](LICENSE)
