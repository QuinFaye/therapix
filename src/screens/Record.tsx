import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import type { Route } from '../App';
import { useRecorder, liveTextSupported } from '../lib/useRecorder';
import { newId, saveEntry } from '../lib/db';
import { makeTitle } from '../lib/title';
import { clock } from '../lib/dates';
import { Check, Close, PauseLine, Retry } from '../components/Icons';
import './Record.css';

const BAR_SHAPE = [0.35, 0.6, 0.9, 0.55, 1, 0.7, 0.45, 0.8, 0.95, 0.5, 0.75, 1, 0.6, 0.4, 0.7, 0.5];

export default function Record({ go }: { go: (r: Route) => void }) {
  const r = useRecorder();
  const [saving, setSaving] = useState(false);
  const textRef = useRef<HTMLDivElement>(null);

  // Start recording as soon as the screen opens.
  useEffect(() => { r.start(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep the newest words in view.
  useEffect(() => {
    textRef.current?.scrollTo({ top: textRef.current.scrollHeight, behavior: 'smooth' });
  }, [r.finalText, r.interim]);

  const done = async () => {
    if (saving) return;
    setSaving(true);
    const { audio, text, duration } = await r.finish();
    const id = newId();
    await saveEntry({ id, createdAt: Date.now(), title: makeTitle(text), text, audio, duration });
    go({ name: 'entry', id });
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
        <span className="mono timer">{clock(r.seconds)}</span>
        <span className="icon-btn" aria-hidden />
      </header>

      <div className="live" ref={textRef}>
        {r.status === 'error' ? (
          <p className="hint">Therapix needs your microphone. Allow it in your browser settings and try again.</p>
        ) : r.finalText || r.interim ? (
          <p>{r.finalText} <span className="interim">{r.interim}</span></p>
        ) : (
          <p className="hint">{liveTextSupported ? 'Start talking...' : 'Start talking. This browser can’t show live text, but your voice is still saved.'}</p>
        )}
      </div>

      <footer className="record-foot">
        <p className="status">{paused ? 'Paused' : 'Listening...'}</p>
        <div className="controls">
          <button className="ctrl white" aria-label={paused ? 'Start over' : 'Pause'} onClick={paused ? r.retry : r.pause}>
            {paused ? <Retry size={22} /> : <PauseLine size={22} />}
          </button>
          <button className="wave-pill" aria-label={paused ? 'Resume' : 'Recording'} onClick={paused ? r.resume : undefined}>
            {BAR_SHAPE.map((s, i) => (
              <motion.span key={i} className="bar"
                animate={{ height: paused ? 4 : 6 + s * r.level * 26 }}
                transition={{ type: 'spring', stiffness: 500, damping: 25 }} />
            ))}
          </button>
          <button className="ctrl black" aria-label="Done" onClick={done} disabled={saving}>
            <Check size={24} color="#fff" stroke={2.4} />
          </button>
        </div>
      </footer>
    </motion.div>
  );
}
