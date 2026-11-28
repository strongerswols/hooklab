import { useCallback, useEffect, useState } from 'react';
import {
  generateDeepPolish,
  generateQuickDraft,
  isFirebaseConfigured,
  prepareDeviceModel,
  probeDeviceModel,
  type AiResult,
  type DeviceStatus,
  type DraftInput,
  type HookKit,
  type Platform,
  type Tone,
} from './lib/ai';
import './App.css';

const PLATFORMS: Platform[] = ['TikTok', 'X', 'Instagram'];
const TONES: Tone[] = ['Funny', 'Bold', 'Educational', 'Hype'];
const HISTORY_KEY = 'hooklab-history-v1';

interface HistoryItem {
  id: string;
  when: string;
  input: DraftInput;
  kit: HookKit;
  engine: string;
}

function loadHistory(): HistoryItem[] {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) ?? '[]') as HistoryItem[];
  } catch {
    return [];
  }
}

function EngineBadge({ engine, latencyMs }: { engine: string; latencyMs: number }) {
  if (engine === 'on-device') {
    return (
      <span className="badge badge-device" title="Answered by Gemini Nano on this device">
        ⚡ On-device · Gemini Nano · {latencyMs} ms
      </span>
    );
  }
  if (engine === 'cloud') {
    return (
      <span className="badge badge-cloud" title="Answered by Gemini 2.5 Flash in the cloud">
        ☁️ Cloud · Gemini 2.5 Flash · {latencyMs} ms
      </span>
    );
  }
  return (
    <span className="badge badge-demo" title="Demo mode — no Firebase project configured">
      🧪 Demo mode (no Firebase) · {latencyMs} ms
    </span>
  );
}

function deviceStatusText(s: DeviceStatus, progress: number): string {
  switch (s) {
    case 'available':
      return '✅ On-device model ready';
    case 'downloading':
      return `⬇️ Downloading on-device model… ${Math.round(progress * 100)}%`;
    case 'unavailable':
      return '☁️ No on-device model — cloud fallback will be used';
    case 'checking':
      return '🔍 Checking on-device model…';
    case 'error':
      return '⚠️ Could not check on-device model';
    default:
      return 'On-device model not prepared yet';
  }
}

export default function App() {
  const [topic, setTopic] = useState('');
  const [platform, setPlatform] = useState<Platform>('TikTok');
  const [tone, setTone] = useState<Tone>('Hype');
  const [language, setLanguage] = useState<'English' | 'Indonesian'>('English');
  const [busy, setBusy] = useState<null | 'quick' | 'polish'>(null);
  const [status, setStatus] = useState('');
  const [result, setResult] = useState<AiResult | null>(null);
  const [deviceStatus, setDeviceStatus] = useState<DeviceStatus>('unknown');
  const [deviceProgress, setDeviceProgress] = useState(0);
  const [history, setHistory] = useState<HistoryItem[]>(() => loadHistory());
  const [copied, setCopied] = useState('');

  const configured = isFirebaseConfigured();

  const saveHistory = useCallback((item: HistoryItem) => {
    setHistory((prev) => {
      const next = [item, ...prev].slice(0, 10);
      try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(next));
      } catch {
        /* storage unavailable — history is best-effort */
      }
      return next;
    });
  }, []);

  const runQuick = useCallback(async () => {
    const input: DraftInput = { topic, platform, tone, language };
    if (!topic.trim()) {
      setStatus('⚠️ Type a video idea first.');
      return;
    }
    setBusy('quick');
    setStatus('Trying on-device first (Gemini Nano)… falls back to cloud if needed.');
    try {
      const res = await generateQuickDraft(input);
      setResult(res);
      setStatus(
        res.engine === 'on-device'
          ? '✅ Drafted on your device — nothing left the browser.'
          : res.engine === 'cloud'
            ? '✅ Drafted in the cloud (on-device model was not available here).'
            : '✅ Drafted in demo mode. Connect Firebase to use real AI.',
      );
      saveHistory({
        id: `${Date.now()}`,
        when: new Date().toLocaleString(),
        input,
        kit: res.kit,
        engine: res.engine,
      });
    } catch (err) {
      setStatus(`❌ Generation failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  }, [topic, platform, tone, language, saveHistory]);

  const runPolish = useCallback(async () => {
    if (!result) return;
    const input: DraftInput = { topic, platform, tone, language };
    setBusy('polish');
    setStatus('Polishing in the cloud (Gemini 2.5 Flash) — the heavy job goes to the bigger model.');
    try {
      const res = await generateDeepPolish(input, result.kit);
      setResult(res);
      setStatus('✅ Full posting kit ready — hook, caption, hashtags and CTA.');
      saveHistory({
        id: `${Date.now()}`,
        when: new Date().toLocaleString(),
        input,
        kit: res.kit,
        engine: res.engine,
      });
    } catch (err) {
      setStatus(`❌ Polish failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setBusy(null);
    }
  }, [topic, platform, tone, language, result, saveHistory]);

  const onPrepareDevice = useCallback(async () => {
    setDeviceStatus('checking');
    try {
      const s = await prepareDeviceModel((p) => setDeviceProgress(p));
      setDeviceStatus(s);
    } catch {
      setDeviceStatus('error');
    }
  }, []);

  const copyText = useCallback(async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(''), 1500);
    } catch {
      setStatus('⚠️ Clipboard blocked — select the text and copy it manually.');
    }
  }, []);

  // Best-effort probe: is the on-device model already available? (No download.)
  useEffect(() => {
    if (!configured) return;
    let cancelled = false;
    (async () => {
      try {
        const s = await probeDeviceModel();
        if (!cancelled) setDeviceStatus(s);
      } catch {
        if (!cancelled) setDeviceStatus('unknown');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [configured]);

  return (
    <main className="page">
      <header className="hero">
        <h1>
          HookLab <span className="logo-dot">●</span>
        </h1>
        <p className="tagline">
          AI hooks &amp; captions for short-video creators. Drafted on your device first,
          polished in the cloud.
        </p>
        <div className="status-row">
          <span className={`pill ${configured ? 'pill-ok' : 'pill-warn'}`}>
            {configured ? '🔥 Firebase connected' : '🧪 Demo mode — add Firebase config to go live'}
          </span>
          <span className="pill">{deviceStatusText(deviceStatus, deviceProgress)}</span>
        </div>
        {configured && deviceStatus !== 'available' && (
          <button type="button" className="btn btn-ghost" onClick={onPrepareDevice} disabled={busy !== null}>
            Prepare on-device model (downloads Gemini Nano)
          </button>
        )}
      </header>

      <section className="card">
        <label className="field-label" htmlFor="topic">
          Your video idea
        </label>
        <textarea
          id="topic"
          value={topic}
          onChange={(e) => setTopic(e.target.value)}
          placeholder="e.g. I found a free mint that pays in 3 days — here's the proof"
          rows={3}
        />

        <div className="controls">
          <div>
            <span className="field-label">Platform</span>
            <div className="chip-row">
              {PLATFORMS.map((p) => (
                <button
                  key={p}
                  type="button"
                  className={`chip ${platform === p ? 'chip-on' : ''}`}
                  onClick={() => setPlatform(p)}
                >
                  {p}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="field-label">Tone</span>
            <div className="chip-row">
              {TONES.map((t) => (
                <button
                  key={t}
                  type="button"
                  className={`chip ${tone === t ? 'chip-on' : ''}`}
                  onClick={() => setTone(t)}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="field-label">Caption language</span>
            <div className="chip-row">
              {(['English', 'Indonesian'] as const).map((l) => (
                <button
                  key={l}
                  type="button"
                  className={`chip ${language === l ? 'chip-on' : ''}`}
                  onClick={() => setLanguage(l)}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="actions">
          <button type="button" className="btn btn-primary" onClick={runQuick} disabled={busy !== null}>
            {busy === 'quick' ? 'Drafting…' : '⚡ Quick draft — on-device first'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={runPolish}
            disabled={busy !== null || !result}
            title="Needs a draft first"
          >
            {busy === 'polish' ? 'Polishing…' : '☁️ Deep polish — full posting kit'}
          </button>
        </div>
        <p className="hint">
          <strong>How hybrid works here:</strong> Quick Draft uses{' '}
          <code>PREFER_ON_DEVICE</code> — Gemini Nano on this device when available, cloud
          fallback otherwise. Deep Polish uses <code>ONLY_IN_CLOUD</code> (Gemini 2.5 Flash)
          because the full kit needs the bigger model. Every answer shows which engine
          actually ran it.
        </p>
        {status && <p className="status">{status}</p>}
      </section>

      {result && (
        <section className="card result">
          <div className="result-head">
            <h2>Your posting kit</h2>
            <EngineBadge engine={result.engine} latencyMs={result.latencyMs} />
          </div>

          <h3>Hooks — pick one</h3>
          <ol className="hooks">
            {result.kit.hooks.map((h, i) => (
              <li key={i}>
                <span>{h}</span>
                <button type="button" className="btn-mini" onClick={() => copyText(`hook-${i}`, h)}>
                  {copied === `hook-${i}` ? 'Copied ✓' : 'Copy'}
                </button>
              </li>
            ))}
          </ol>

          <h3>Caption</h3>
          <pre className="caption">{result.kit.caption}</pre>
          <button type="button" className="btn-mini" onClick={() => copyText('caption', result.kit.caption)}>
            {copied === 'caption' ? 'Copied ✓' : 'Copy caption'}
          </button>

          <h3>Hashtags</h3>
          <p className="tags">{result.kit.hashtags.join(' ')}</p>
          <button
            type="button"
            className="btn-mini"
            onClick={() => copyText('tags', result.kit.hashtags.join(' '))}
          >
            {copied === 'tags' ? 'Copied ✓' : 'Copy hashtags'}
          </button>
          {result.kit.cta && <p className="cta">CTA: {result.kit.cta}</p>}
        </section>
      )}

      {history.length > 0 && (
        <section className="card history">
          <h2>Recent kits</h2>
          <ul>
            {history.slice(0, 5).map((h) => (
              <li key={h.id}>
                <button
                  type="button"
                  className="history-item"
                  onClick={() => {
                    setTopic(h.input.topic);
                    setPlatform(h.input.platform);
                    setTone(h.input.tone);
                    setResult({ kit: h.kit, engine: h.engine as AiResult['engine'], latencyMs: 0, modelLabel: '' });
                    setStatus(`Loaded kit from ${h.when}.`);
                    window.scrollTo({ top: 0, behavior: 'smooth' });
                  }}
                >
                  <span className="history-topic">{h.input.topic}</span>
                  <span className="history-meta">
                    {h.input.platform} · {h.engine} · {h.when}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <footer className="footer">
        <p>
          Built with Firebase AI Logic hybrid inference (Gemini Nano on-device + Gemini 2.5
          Flash cloud). On-device inference needs desktop Chrome 139+ with the Prompt API
          flag enabled; everywhere else the app falls back to the cloud automatically.
        </p>
      </footer>
    </main>
  );
}
