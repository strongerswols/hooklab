// HookLab — AI layer (Firebase AI Logic hybrid inference).
//
// HOW HYBRID WORKS HERE
// ----------------------
// Quick Draft uses a hybrid model with InferenceMode.PREFER_ON_DEVICE:
// the Firebase AI Logic SDK runs the prompt on Gemini Nano (on-device,
// Chrome Prompt API) when the model is available, and falls back to the
// cloud model (Gemini 2.5 Flash) otherwise. Deep Polish uses
// InferenceMode.ONLY_IN_CLOUD because the full posting kit needs the
// bigger cloud model.
//
// The SDK does not report which engine answered a call, so the UI labels
// the engine from a pre-call probe of the Chrome Prompt API
// (LanguageModel.availability()): 'available' means the hybrid call will
// run on-device; anything else means the cloud fallback will answer.
// This is labelled honestly in the UI as the engine that will run the call.
//
// On-device inference is single-turn text generation only (no chat), which
// is exactly what both features need. It requires desktop Chrome 139+ with
// the Prompt API flag enabled (chrome://flags/#prompt-api-for-gemini-nano-
// multimodal-input). On any other browser/device the app still works via
// the cloud fallback — that is the whole point of hybrid inference.

import {
  getAI,
  getGenerativeModel,
  GoogleAIBackend,
  InferenceMode,
  type GenerativeModel,
} from 'firebase/ai';
import { getFirebaseApp, isFirebaseConfigured } from './firebase';
import { mockDeepPolish, mockQuickDraft } from './demo';

export type Engine = 'on-device' | 'cloud' | 'demo';
export type Platform = 'TikTok' | 'X' | 'Instagram';
export type Tone = 'Funny' | 'Bold' | 'Educational' | 'Hype';

export interface DraftInput {
  topic: string;
  platform: Platform;
  tone: Tone;
  language: 'English' | 'Indonesian';
}

export interface HookKit {
  hooks: string[];
  caption: string;
  hashtags: string[];
  cta?: string;
}

export interface AiResult {
  kit: HookKit;
  engine: Engine;
  latencyMs: number;
  modelLabel: string;
}

export type DeviceStatus =
  | 'unknown'
  | 'checking'
  | 'available'
  | 'downloading'
  | 'unavailable'
  | 'error';

/** Cloud model for the fallback and for Deep Polish. Free tier, no billing.
 * 28 Nov 2026: gemini-2.5-flash is no longer available to new users
 * (API returns NOT_FOUND, directing to gemini-3.8-flash). */
const CLOUD_MODEL = 'gemini-3.8-flash';

let hybridModel: GenerativeModel | null = null;
let cloudModel: GenerativeModel | null = null;

function getHybridModel(): GenerativeModel {
  const app = getFirebaseApp();
  if (!app) throw new Error('Firebase is not configured.');
  if (!hybridModel) {
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    hybridModel = getGenerativeModel(ai, {
      mode: InferenceMode.PREFER_ON_DEVICE,
      inCloudParams: { model: CLOUD_MODEL },
    });
  }
  return hybridModel;
}

function getCloudModel(): GenerativeModel {
  const app = getFirebaseApp();
  if (!app) throw new Error('Firebase is not configured.');
  if (!cloudModel) {
    const ai = getAI(app, { backend: new GoogleAIBackend() });
    cloudModel = getGenerativeModel(ai, {
      mode: InferenceMode.ONLY_IN_CLOUD,
      inCloudParams: { model: CLOUD_MODEL },
    });
  }
  return cloudModel;
}

// ---------------------------------------------------------------------------
// On-device availability probe (Chrome Prompt API, guarded — desktop only)
// ---------------------------------------------------------------------------

interface PromptApi {
  availability: () => Promise<string>;
}

function getPromptApi(): PromptApi | null {
  const lm = (window as unknown as { LanguageModel?: PromptApi }).LanguageModel;
  return lm ?? null;
}

async function promptAvailability(): Promise<string | null> {
  const api = getPromptApi();
  if (!api) return null;
  try {
    return await api.availability();
  } catch {
    return null;
  }
}

/** Best-effort check: is the on-device model already usable? No download. */
export async function probeDeviceModel(): Promise<DeviceStatus> {
  if (!isFirebaseConfigured()) return 'unknown';
  const availability = await promptAvailability();
  if (availability === null) return 'unavailable';
  if (availability === 'available') return 'available';
  if (availability === 'downloading') return 'downloading';
  return 'unavailable';
}

/**
 * Download / prepare the on-device model. MUST be called from a user
 * gesture (button click). Reports download progress 0..1.
 */
export async function prepareDeviceModel(
  onProgress: (progress: number) => void,
): Promise<DeviceStatus> {
  const model = getHybridModel();
  try {
    await model.initializeDeviceModel(onProgress);
  } catch (err) {
    console.warn('[HookLab] initializeDeviceModel failed:', err);
    return 'error';
  }
  return probeDeviceModel();
}

// ---------------------------------------------------------------------------
// Prompts + parsing
// ---------------------------------------------------------------------------

function buildQuickPrompt(input: DraftInput): string {
  return [
    'You write scroll-stopping hooks and captions for short-video creators.',
    `Platform: ${input.platform}. Tone: ${input.tone}. Write everything in ${input.language}.`,
    'Tone guide: Funny = playful and self-aware; Bold = blunt and confident; Educational = clear, step by step; Hype = high-energy and urgent.',
    `Video idea: "${input.topic}"`,
    'First, find the single most concrete detail in the idea — a number, a name, a price, a deadline, or a result — and build every hook around it. If the idea has no concrete detail, use the most specific thing it does say; never pad it with vague praise.',
    'Give 3 hooks, each a DIFFERENT angle: (1) a curiosity gap, (2) a bold claim or result, (3) a direct benefit or relatable POV. Each hook max 12 words and readable as on-screen text in the first 3 seconds.',
    'Never use these generic openers: "stop scrolling", "nobody is talking about", "you won\'t believe", "this changed everything", or praise like "amazing / incredible" with no concrete fact behind it.',
    'Style example only, never copy the wording — BAD: "This free mint is amazing, don\'t miss it!" GOOD: "Free mint, 0 BNB, closes tonight — I already claimed mine."',
    'Do not invent numbers, prices, dates, or rewards that are not in the idea.',
    'Reply with ONLY this JSON object, no other text:',
    '{"hooks": ["hook 1 (max 12 words)", "hook 2", "hook 3"], "caption": "one short caption, max 3 lines", "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4", "#tag5"]}',
    'Rules: hooks must be punchy and specific to the idea, never generic. Caption restates the concrete detail and ends with one clear next step (save, follow, or comment). Hashtags must be lowercase, no spaces, a mix of niche tags from the idea and broad tags for the platform.',
  ].join('\n');
}

function buildPolishPrompt(input: DraftInput, draft: HookKit): string {
  return [
    'You are a senior short-video strategist. Take this draft and turn it into a complete posting kit.',
    `Platform: ${input.platform}. Tone: ${input.tone}. Write everything in ${input.language}.`,
    'Tone guide: Funny = playful and self-aware; Bold = blunt and confident; Educational = clear, step by step; Hype = high-energy and urgent.',
    `Video idea: "${input.topic}"`,
    `Draft hooks: ${draft.hooks.join(' | ')}`,
    `Draft caption: ${draft.caption}`,
    `Draft hashtags: ${draft.hashtags.join(' ')}`,
    'Sharpen the hooks: keep the best hook first and keep the three angles different (curiosity gap, bold claim or result, direct benefit or POV). Every hook must name the concrete detail from the idea — a number, name, price, deadline, or result — not vague praise.',
    'Never use generic openers ("stop scrolling", "nobody is talking about", "you won\'t believe", "this changed everything") and never invent numbers, prices, dates, or rewards that are not in the idea or the draft. Only use facts from the idea and the draft.',
    'Reply with ONLY this JSON object, no other text:',
    '{"hooks": ["best hook, sharpened", "second hook", "third hook"], "caption": "full caption with line breaks, a 3-bullet value list, and a call to action", "hashtags": ["#tag1", "#tag2", "#tag3", "#tag4", "#tag5", "#tag6"], "cta": "one short call to action"}',
    'Rules: caption must read like a real creator wrote it, not an ad — open with the concrete detail, use the 3-bullet list to deliver the value, and end with a question or call to action that invites comments. Hashtags lowercase, relevant, mix of niche and broad.',
  ].join('\n');
}

/** Parse the model's JSON; fall back to treating the raw text as a kit. */
function parseKit(text: string): HookKit {
  const match = text.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const data = JSON.parse(match[0]) as Partial<HookKit>;
      const hooks = Array.isArray(data.hooks) ? data.hooks.filter(Boolean).slice(0, 3) : [];
      const caption = typeof data.caption === 'string' ? data.caption : '';
      const hashtags = Array.isArray(data.hashtags) ? data.hashtags.filter(Boolean) : [];
      if (hooks.length > 0 && caption) {
        return {
          hooks,
          caption,
          hashtags: hashtags.length > 0 ? hashtags : ['#fyp'],
          cta: typeof data.cta === 'string' ? data.cta : undefined,
        };
      }
    } catch {
      /* fall through to the plain-text fallback */
    }
  }
  const lines = text
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);
  const tags = [...text.matchAll(/#[\p{L}\p{N}_]+/gu)].map((m) => m[0]);
  return {
    hooks: lines.slice(0, 3),
    caption: text.trim(),
    hashtags: [...new Set(tags)].slice(0, 6),
    cta: undefined,
  };
}

async function runPrompt(model: GenerativeModel, prompt: string): Promise<string> {
  const result = await model.generateContent(prompt);
  return result.response.text();
}

// ---------------------------------------------------------------------------
// Public API used by the UI
// ---------------------------------------------------------------------------

export { isFirebaseConfigured };

/** Quick draft: on-device first (PREFER_ON_DEVICE), cloud fallback. */
export async function generateQuickDraft(input: DraftInput): Promise<AiResult> {
  const started = performance.now();
  if (!isFirebaseConfigured()) {
    const kit = await mockQuickDraft(input);
    return { kit, engine: 'demo', latencyMs: Math.round(performance.now() - started), modelLabel: 'Demo mock' };
  }
  const model = getHybridModel();
  const engine: Engine = (await promptAvailability()) === 'available' ? 'on-device' : 'cloud';
  const text = await runPrompt(model, buildQuickPrompt(input));
  return {
    kit: parseKit(text),
    engine,
    latencyMs: Math.round(performance.now() - started),
    modelLabel: engine === 'on-device' ? 'Gemini Nano (on-device)' : 'Gemini 2.5 Flash (cloud)',
  };
}

/** Deep polish: cloud only (ONLY_IN_CLOUD) — the full kit needs the big model. */
export async function generateDeepPolish(input: DraftInput, draft: HookKit): Promise<AiResult> {
  const started = performance.now();
  if (!isFirebaseConfigured()) {
    const kit = await mockDeepPolish(input, draft);
    return { kit, engine: 'demo', latencyMs: Math.round(performance.now() - started), modelLabel: 'Demo mock' };
  }
  const model = getCloudModel();
  const text = await runPrompt(model, buildPolishPrompt(input, draft));
  return {
    kit: parseKit(text),
    engine: 'cloud',
    latencyMs: Math.round(performance.now() - started),
    modelLabel: 'Gemini 2.5 Flash (cloud)',
  };
}
