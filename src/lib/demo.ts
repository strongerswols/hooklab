// HookLab — demo-mode generator.
//
// When no Firebase config is present (no VITE_FIREBASE_* env vars), the app
// runs in DEMO MODE so the UI can be tested end-to-end without credentials.
// The mock fills the same HookKit shape the real AI returns, using the user's
// own topic text. DEMO MODE is clearly labelled in the UI and is NEVER used
// once a Firebase project is configured — then src/lib/ai.ts calls the real
// Firebase AI Logic hybrid model. Demo mode must not be used for the
// submission video: the video must show real Firebase AI Logic calls.

import type { DraftInput, HookKit } from './ai';

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function pick<T>(arr: T[], seed: number): T {
  return arr[Math.abs(seed) % arr.length];
}

export async function mockQuickDraft(input: DraftInput): Promise<HookKit> {
  // Small artificial delay so the loading / latency UI behaves realistically.
  await sleep(500 + Math.random() * 600);
  const t = input.topic.trim();
  const seed = t.length * 7 + input.platform.length;
  const hookStyles = [
    `Stop scrolling — ${t} just changed everything.`,
    `Nobody is talking about ${t} (yet). Here's why you should.`,
    `I tried ${t} so you don't have to. The result? Unreal.`,
    `POV: you finally understand ${t}.`,
    `3 things about ${t} I wish I knew earlier.`,
  ];
  const hooks = [0, 1, 2].map((i) => pick(hookStyles, seed + i));
  const toneLine =
    input.tone === 'Funny'
      ? 'Yes, I said what I said. 😅'
      : input.tone === 'Bold'
        ? 'No fluff. Just facts.'
        : input.tone === 'Educational'
          ? 'Save this for later — you will need it.'
          : 'If this hits, you know what to do. 🔥';
  const caption = `${hooks[0]}\n\n${t} — broken down the simple way. ${toneLine}\n\nFollow for more.`;
  const baseTags = t
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, '')
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 3)
    .map((w) => `#${w}`);
  const hashtags = [...new Set([...baseTags, '#fyp', '#creator', '#viral'])].slice(0, 6);
  return { hooks, caption, hashtags, cta: toneLine };
}

export async function mockDeepPolish(input: DraftInput, draft: HookKit): Promise<HookKit> {
  await sleep(900 + Math.random() * 900);
  const t = input.topic.trim();
  const caption = `${draft.hooks[0]}\n\nHere's the full story on ${t}:\n• The problem everyone ignores\n• The one trick that actually works\n• What to do next (takes 2 minutes)\n\nDrop a 🔥 if you want part 2. Follow for more ${input.platform} tips.`;
  const hashtags = [...new Set([...draft.hashtags, '#learnontiktok', '#tips', '#howto'])].slice(0, 8);
  return {
    hooks: draft.hooks,
    caption,
    hashtags,
    cta: 'Drop a 🔥 if you want part 2.',
  };
}
