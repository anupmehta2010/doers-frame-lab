# DOERS — HH Goa 2026 Frame Lab

A production-ready **PFP frame, Builder ID, and three-person Crew Poster generator** built for Hacker House Goa 2026 Open Trials — Task 01.

![DOERS Frame Lab preview](docs/preview.webp)

## Team

**DOERS**

- [@anupmehta2010](https://x.com/anupmehta2010)
- [@lakshmi_m_16](https://x.com/lakshmi_m_16)
- [@shlok467](https://x.com/shlok467)

## What ships

- **Three original formats:** 1080×1350 Builder ID, 1080×1080 PFP frame, and 1600×900 Crew Poster.
- **Real photo handling:** JPG, PNG, WebP, HEIC, and HEIF; portrait, landscape, and off-centre images are accepted.
- **AI auto-framing:** a local MediaPipe face model detects single or multiple faces, corrects sideways/upside-down photos, levels tilted eye lines, assigns natural headroom, and chooses a safe crop/zoom. Browser-native detection and a lightweight saliency/skin/edge heuristic provide fallbacks. No crop step is required.
- **General-purpose personalisation:** any solo builder or team of 1–3 can edit names, X handles, stack/role, identity name, location, proof link, and stack-aware builder classes. Inputs start empty with translucent example placeholders that disappear on focus; text drafts auto-save locally.
- **Automatic art direction:** gentle exposure/contrast/saturation balancing plus an `Auto` visual signal that picks Field, Sunset, or Night from the uploaded photo. Every choice remains unmistakably HH Goa.
- **Full-resolution PNG export:** drawn directly to a high-resolution Canvas rather than screenshotting DOM.
- **One-click Team Kit:** packages an individual Builder ID for every active member (1–3), the combined Crew Poster, post copy, and a readme into one ZIP.
- **Share to X:** exact file sharing through the mobile Web Share API; desktop creates a temporary public page with dynamic Open Graph/Twitter image tags and opens a pre-filled X composer. Copy Image supports direct paste into X where the browser allows it.
- **No login or signup wall.** The complete creation and download flow runs in one pass.
- **Privacy first:** text drafts stay in local storage; photos remain in-browser unless the user explicitly asks for a temporary public preview link.
- **Mobile friendly and accessible:** responsive layout, camera input, keyboard focus states, reduced-motion support, and labelled controls.

## Run locally

Requirements: Node.js 20+

```bash
npm install
npm run dev
```

Open `http://localhost:4173`.

Production check and start:

```bash
npm run check
npm start
```

## Deploy

### Docker / Render / Railway (recommended)

```bash
docker build -t doers-frame-lab .
docker run -p 4173:4173 -e PUBLIC_URL=https://your-domain.example doers-frame-lab
```

The included `render.yaml` and `Dockerfile` are ready for a GitHub-connected deployment. If `PUBLIC_URL` is omitted, the server derives its canonical URL from the incoming request.

### Static hosting

The visual generator and direct mobile file-share work as a static Vite build:

```bash
npm run build
```

Host `dist/` anywhere. The server-backed temporary OG-image link will not be available on purely static hosting; the app automatically downloads the PNG and opens the X composer instead.

## Share flow

Browsers do not let a website silently attach a local file to an X web intent.

1. On supported phones, **Share to X** hands the real PNG and pre-filled caption to the native share sheet. Choose X.
2. On desktop, the app sends the generated PNG only after the user clicks **Share to X**, creates `/s/:id`, and opens X with that link. The page exposes the generated graphic through `twitter:image` and `og:image`.
3. If the share-link service is disabled or unavailable, the PNG downloads and the pre-filled X composer still opens.

Temporary share files expire after seven days by default (`SHARE_TTL_HOURS`). For durable server-side links, mount `data/shares` on persistent storage. X generally caches an image after its first crawl.

## Project structure

```text
src/
  components/PhotoUploader.tsx  # file/camera/drop-zone interaction
  lib/photo.ts                  # HEIC + local face detection, rotation, levelling, crop and zoom
  lib/render.ts                 # 3 high-res renderers, smart enhancement + themes
  lib/share.ts                  # download, caption, X intent helpers
  App.tsx                       # complete generator flow
server.mjs                      # app server + temporary OG share pages
public/brand/                   # local challenge/event assets and fonts
public/mediapipe/               # local WASM runtime + short-range face model
SUBMISSION.md                   # launch checklist and ready-to-post copy
```

## Scripts

- `npm run dev` — Express + Vite development server
- `npm run typecheck` — strict TypeScript check
- `npm run build` — production Vite build
- `npm run check` — typecheck and production build
- `npm start` — serve the production build and share-link endpoints

## Challenge alignment

See [`docs/task-coverage.md`](docs/task-coverage.md) for the requirement-by-requirement implementation map and test record. The competitor review and deliberate differentiators are recorded in [`docs/benchmark-notes.md`](docs/benchmark-notes.md).

## Brand note

This is a shortlisting-task submission, not an official HH Goa product. The palette and bundled event marks/fonts are used only to create an on-theme hackathon entry. Event details: [hhgoa.com](https://hhgoa.com/) and [Devfolio](https://hacker-house-goa-2026.devfolio.co/overview).
