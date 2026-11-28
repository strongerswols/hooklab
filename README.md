# HookLab — AI hooks & captions, on-device first

**#BuildHybridAI 2026 entry (Web/Chrome platform).** A posting-kit studio for
short-video creators (TikTok / X / Instagram): type a video idea, get 3 hooks,
a caption and hashtags. Quick drafts run **on-device first** (Gemini Nano via
Firebase AI Logic hybrid inference, `PREFER_ON_DEVICE`) and fall back to the
cloud (Gemini 2.5 Flash) when no on-device model is available. Deep Polish
runs **cloud-only** (`ONLY_IN_CLOUD`) because the full kit needs the bigger
model. Every answer shows a badge with the engine that actually ran it, plus
latency — so the hybrid routing is visible, not just claimed.

## Why this is a real hybrid use case

- **Privacy:** unreleased video ideas are a creator's unfinished work. Quick
  drafts never leave the device when Nano is available.
- **Cost & speed:** short drafts are exactly what the small on-device model is
  good at — free and instant. The heavy rewrite goes to the cloud model.
- **Reach:** on phones and browsers without Nano the app still works via the
  cloud fallback — the same experience everywhere.

## Tech

- Vite + React 19 + TypeScript, Firebase JS SDK v13 (`firebase/ai`)
- `getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE, inCloudParams: { model: 'gemini-2.5-flash' } })`
- `model.initializeDeviceModel()` after a user gesture (Prepare button)
- Firebase App Check (debug provider for local dev; reCAPTCHA v3 for hosted)
- No other backends. Draft history lives in `localStorage`.

## Run it

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # production build into dist/
```

Without Firebase config the app runs in **clearly-labelled DEMO MODE** (mock
drafts) so the UI can be tested end to end. Connect Firebase to use real AI.

## Connect Firebase (required for the real app)

1. Create a project at https://console.firebase.google.com (free, no billing
   needed for text inference with `gemini-2.5-flash`).
2. In the console go to **AI Services > AI Logic > Get started**, choose the
   **Gemini Developer API** provider (free), and register a Web app.
3. Copy `.env.example` to `.env` and fill in the six `VITE_FIREBASE_*` values
   from Project settings > Your apps.
4. App Check: on first run in dev mode the app prints a debug token in the
   browser console — register it once at **App Check > Apps > Manage debug
   tokens**. (Debug tokens are accepted for hackathon submissions. For a
   hosted build, set `VITE_FIREBASE_APPCHECK_SITE_KEY` to a reCAPTCHA v3 site
   key instead.)
5. Restart `npm run dev`.

## Try the on-device path

On-device inference only works on **desktop Chrome 139+**:

1. Open `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and set
   it to **Enabled**, then restart Chrome.
2. Open the app, click **Prepare on-device model** (this downloads Gemini
   Nano, ~a few hundred MB, once).
3. Run **Quick draft** — the result badge should read
   "⚡ On-device · Gemini Nano". On any other browser the same button falls
   back to "☁️ Cloud · Gemini 2.5 Flash" automatically.

## Submission

- Devpost: https://firebasehybridaihackathon.devpost.com
- Platform: Web (Chrome). License: MIT (see `LICENSE`).
- Repo must stay public with this README, a working demo video (≤3 min,
  YouTube, English), and a hosted URL if possible.
- **Never commit `.env`, App Check debug tokens, or service-account keys.**
