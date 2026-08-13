# Task 01 coverage

Source brief: **HH Goa 2026 Shortlisting Task — Frame / ID Card Generator**.

| Requirement | Implementation |
|---|---|
| Upload common photos | File picker, drag/drop, and camera input accept JPG, PNG, WebP, HEIC, and HEIF. HEIC is converted client-side with `heic2any`. |
| Format A: PFP frame | Original 1080×1080 HH Goa frame with photo-first composition, event mark, personal name/handle, team, and #FrameInGoa. |
| Format B: Builder ID | Original 1080×1350 field-pass layout with photo, name, X handle, stack, team, generated builder class, serial, status, and event details. |
| Teammates in one frame | Responsive 1600×900 Crew Poster for any team size from one to three. Every active slot has editable photo, name, handle, stack, city, and proof link. |
| Team-ready delivery | One-click Team Kit ZIP exports an individual Builder ID for each active member, the combined Crew Poster, ready post copy, and a readme. |
| Creative variants without losing brand | Field, Sunset, and Night use the same HH Goa visual language. Auto mode analyses image luminance/warmth and selects a suitable signal automatically. |
| Personal builder class | Stack-aware title pools generate relevant classes for AI, Web3, frontend, backend, product, infra, mobile, and general builders. |
| Fast generation | All editing and image composition are in-browser Canvas operations. The HEIC decoder is lazy-loaded only for HEIC/HEIF input. |
| Real photo handling | Cover rendering preserves aspect ratio. A bundled MediaPipe detector finds one or multiple faces, tests right-angle orientations, levels the dominant eye line, assigns natural headroom, and computes format-aware crop/zoom. Browser-native face detection and saliency provide fallbacks. |
| No manual crop assumption | Upload immediately produces an output. There is no required crop dialog: face alignment, 90°/180°/270° correction, fine levelling, focal positioning, and zoom are automatic. |
| On-brand | HH Goa green/yellow/cream/pink palette, local Victor Mono/Imbue type, Goa field-pass language, waves, palms, sun, beach coordinates, dates, and 2:47 PM credit. |
| Downloadable output | `canvas.toBlob()` emits a real full-resolution PNG with a useful filename. |
| Share to X | Mobile: native file share with the PNG. Desktop: generated temporary link with `twitter:card`, `twitter:image`, `og:image`, and a pre-filled X intent. Fallback downloads the image and opens the composer. |
| Pre-filled caption | Format-aware copy includes Team DOERS, the relevant builder, generator link, and mandatory `#FrameInGoa`. A one-click Copy action is included. |
| No login/signup gate | No accounts, cookies, or authentication. Editable text drafts are saved only in the current browser. |
| Functional creator controls | New/reset, Surprise Me, team size, format/theme selectors, uploads/camera, title generation, optional identity details, PNG/ZIP downloads, Copy Image, Copy Caption, and Share to X all have implemented actions and feedback. Personal fields start empty; translucent examples are real placeholders and disappear immediately on focus. |
| Mobile friendly | Responsive 390 px layout tested, mobile camera capture input, large tap targets, and constrained canvas preview. |
| Privacy | Photos never leave the device during edit/export. Server upload occurs only when the user explicitly requests a public preview link. |

## Selection-framework context applied

The selection document says:

- the team is the selection unit and teams can contain one to three people;
- every member submits the same task individually;
- the team clears only when every member has submitted and passed;
- task performance is the main selection signal, with shipped proof and clear thinking adding context.

The repository therefore includes a shared team-ready generator, per-member profiles, a combined team output, deployment files, a testable server, and an individual submission checklist for all three DOERS.

## Verification record

Verified on 13 August 2026:

- strict TypeScript check passes;
- Vite production build passes;
- Express health endpoint returns HTTP 200;
- temporary share creation returns HTTP 201;
- generated share page contains `twitter:image` metadata;
- 1080×1350 PNG download succeeds;
- PFP switch changes canvas to 1080×1080;
- Crew switch changes canvas to 1600×900;
- Field, Sunset, and Night render with readable contrast;
- Team Kit ZIP adapts to the selected team size and contains every active ID, 1 Crew Poster, post copy, and a readme;
- editable identity text persists locally across reloads while photos remain session-only;
- New/reset, Surprise Me, Copy Image, Copy Caption, format/theme/team-size controls, and optional details were interaction-tested;
- JPG/PNG upload path and automatic saliency fallback succeed;
- MediaPipe detects a portrait face and applies automatic crop/zoom;
- a pixel-rotated 90° portrait is detected, corrected by 270°, and exported upright;
- a 13° tilted portrait is automatically levelled by approximately 14°;
- responsive layout audit passes at 320, 360, 390, 480, 600, 768, 880, 900, 970, 1024, 1120, 1200, and 1440 px with no horizontal overflow;
- Visual Signal header items never intersect, all labels stay visible, and the options automatically switch between 4-column and 2-column layouts where space is tight;
- no browser console or page errors in the tested flows.
