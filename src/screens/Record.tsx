import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { Route } from '../App';
import { useRecorder, micLog, log } from '../lib/useRecorder';
import { newId, saveEntry, type Entry } from '../lib/db';
import { makeTitle } from '../lib/title';
import { clock } from '../lib/dates';
import { Check, Close, PauseLine, Play } from '../components/Icons';
import './Record.css';

const BAR_SHAPE = [0.35, 0.6, 0.9, 0.55, 1, 0.7, 0.45, 0.8, 0.95, 0.5, 0.75, 1, 0.6, 0.4, 0.7, 0.5];

export default function Record({ go }: { go: (r: Route) => void }) {
  const r = useRecorder();
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState('');
  const unsaved = useRef<Entry | null>(null); // a finished recording that couldn't be saved yet
  const [showLog, setShowLog] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);

  // Start recording as soon as the screen opens.
  useEffect(() => { r.start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the newest words in view.
  useEffect(() => {
    textRef.current?.scrollTo({ top: textRef.current.scrollHeight, behavior: 'smooth' });
  }, [r.finalText, r.interim]);

  const save = async (entry: Entry) => {
    setSaving(true);
    setProblem('');
    try {
      await saveEntry(entry);
      unsaved.current = null;
      go({ name: 'entry', id: entry.id });
    } catch (err) {
      log('save failed: ' + (err as Error)?.message);
      unsaved.current = entry;
      setProblem('That didn\u2019t save. Your recording is still here, so tap Try again.');
      setSaving(false);
    }
  };

  const tryAgain = () => {
    if (unsaved.current) { save(unsaved.current); return; }
    setProblem('');
    r.retry();
  };

  const done = async () => {
    if (saving) return;
    setSaving(true);
    const { audio, text, duration } = await r.finish();
    log(`done: ${audio.size} bytes, ${text.length} letters`);
    // Don't save an empty entry if the mic didn't actually pick anything up.
    if (!text && audio.size < 2000) {
      setSaving(false);
      setProblem('Nothing was recorded, so nothing was saved. Check that Therapix can use your microphone and try again.');
      return;
    }
    await save({ id: newId(), createdAt: Date.now(), title: text ? makeTitle(text) : 'Voice note', text, audio: audio.size ? audio : undefined, duration });
  };

  const close = () => { r.cancel(); go({ name: 'home' }); };
  const paused = r.status === 'paused';

  return (
    <motion.div className="screen record" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      {/* The soft moving gradient that fills the screen */}
      <div className={`wash ${paused ? 'is-paused' : ''}`}>
        <span className="blob b1" /><span className="blob b2" /><span className="blob b3" />
      </div>

      <header className="top-bar">
        <button className="icon-btn glass" aria-label="Close" onClick={close}><Close size={18} /></button>
        <button className="mono timer" onClick={() => setShowLog(!showLog)}>{clock(r.seconds)}</button>
        <span className="icon-btn" aria-hidden />
      </header>

      {showLog && <pre className="mic-log" onClick={() => setShowLog(false)}>{micLog.join('\n') || 'Nothing yet'}</pre>}

      <div className="live" ref={textRef}>
        {problem || r.status === 'error' ? (
          <div className="problem">
            <p className="hint">{problem || r.errorMsg}</p>
            <button className="try-again" onClick={tryAgain}>Try again</button>
          </div>
        ) : r.finalText || r.interim ? (
          <p>{r.finalText} <span className="interim">{r.interim}</span></p>
        ) : (
          <p className="hint">
            {r.status === 'starting' || r.status === 'idle'
              ? 'Starting your mic...'
              : r.liveText ? 'Start talking...' : 'Start talking. Live text isn’t available here, but your voice is still being recorded.'}
          </p>
        )}
      </div>

      <footer className="record-foot">
        <p className="status">{paused ? 'Paused' : r.status === 'recording' ? 'Listening...' : '\u00a0'}</p>
        <div className="controls">
          <button className="ctrl white" aria-label={paused ? 'Resume' : 'Pause'} onClick={paused ? r.resume : r.pause} disabled={!!problem || (r.status !== 'recording' && !paused)}>
            {paused ? <Play size={20} /> : <PauseLine size={22} />}
          </button>
          <button className="wave-pill" aria-label={paused ? 'Resume' : 'Recording'} onClick={paused ? r.resume : undefined}>
            {BAR_SHAPE.map((s, i) => (
              <motion.span key={i} className="bar"
                animate={{ height: paused ? 4 : 6 + s * r.level * 26 }}
                transition={{ type: 'spring', stiffness: 500, damping: 25 }} />
            ))}
          </button>
          <button className="ctrl black" aria-label="Done" onClick={done} disabled={saving || !!problem || (r.status !== 'recording' && !paused)}>
            <Check size={24} color="#fff" stroke={2.4} />
          </button>
        </div>
      </footer>
    </motion.div>
  );
}
