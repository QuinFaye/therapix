import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { Route } from '../App';
import { deleteEntry, getEntry, saveEntry, type Entry } from '../lib/db';
import { clock, fullDate } from '../lib/dates';
import { Back, More, Pause, Play, Trash } from '../components/Icons';
import './Entry.css';

export default function EntryScreen({ id, go }: { id: string; go: (r: Route) => void }) {
  const [entry, setEntry] = useState<Entry | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const [problem, setProblem] = useState('');
  const edited = useRef(false);
  const warned = useRef(false);

  useEffect(() => { getEntry(id).then((e) => setEntry(e ?? null), () => setProblem('This entry couldn\u2019t be opened. Go back and try again.')); }, [id]);

  // Save edits a moment after typing stops.
  const saveTimer = useRef<number>(0);
  const update = (patch: Partial<Entry>) => {
    if (!entry) return;
    const next = { ...entry, ...patch };
    setEntry(next);
    edited.current = true;
    window.clearTimeout(saveTimer.current);
    saveTimer.current = window.setTimeout(() => saveEntry(next).catch(() => {}), 400);
  };

  const back = async () => {
    window.clearTimeout(saveTimer.current);
    // If saving fails, say so once. A second tap leaves anyway, so you're never stuck here.
    if (entry && edited.current && !warned.current) {
      try { await saveEntry(entry); } catch {
        warned.current = true;
        setProblem('Your last edit didn\u2019t save. Copy it if you need it, then tap back again to leave.');
        return;
      }
    }
    go({ name: 'home' });
  };
  const remove = async () => {
    window.clearTimeout(saveTimer.current); // so a late save can't bring it back
    try { await deleteEntry(id); go({ name: 'home' }); } catch {
      setMenuOpen(false);
      setProblem('That entry couldn\u2019t be deleted. Try again in a moment.');
    }
  };

  return (
    <motion.div className="screen entry" initial={{ x: '100%' }} animate={{ x: 0 }} exit={{ x: '100%' }}
      transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
      <header className="top-bar">
        <button className="icon-btn" aria-label="Back" onClick={back}><Back /></button>
        <button className={`icon-btn ${menuOpen ? 'is-on' : ''}`} aria-label="More" onClick={() => setMenuOpen(!menuOpen)}><More stroke={2.6} /></button>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <>
            <div className="scrim" onClick={() => setMenuOpen(false)} />
            <motion.div className="menu" initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0, scale: 0.95 }}>
              <button className="danger" onClick={remove}><Trash size={18} /> Delete entry</button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {problem && <p className="save-failed" role="alert">{problem}</p>}

      {entry && (
        <div className="entry-scroll">
          <input className="entry-title" value={entry.title} onChange={(e) => update({ title: e.target.value })} aria-label="Title" />
          <p className="entry-date mono">{fullDate(entry.createdAt)}</p>
          {entry.audio && <VoiceNote audio={entry.audio} duration={entry.duration ?? 0} />}
          <AutoTextarea value={entry.text} placeholder="Nothing here yet. Tap to write." onChange={(text) => update({ text })} />
          <div style={{ height: 180 }} />
        </div>
      )}
      <div className="cloud" />
    </motion.div>
  );
}

// Small pill that grows into a player when you tap it.
function VoiceNote({ audio, duration }: { audio: Blob; duration: number }) {
  const url = useMemo(() => URL.createObjectURL(audio), [audio]);
  const el = useRef<HTMLAudioElement>(null);
  // When leaving the entry, fully unload the player. On iPhone a loaded player
  // keeps the phone in "playback" mode, which can stop the next recording.
  useEffect(() => () => {
    const a = el.current;
    if (a) { a.pause(); a.removeAttribute('src'); a.load(); }
    URL.revokeObjectURL(url);
  }, [url]);
  const [open, setOpen] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState(0);
  const bars = useMemo(() => Array.from({ length: 26 }, (_, i) => 4 + Math.abs(Math.sin(i * 1.7) * Math.cos(i * 0.55)) * 20), []);
  const progress = duration ? time / duration : 0;

  const toggle = () => {
    const a = el.current!;
    if (!open) setOpen(true);
    if (a.paused) a.play(); else a.pause();
  };

  return (
    <motion.div layout className={`voice ${open ? 'is-open' : ''}`} onClick={toggle} transition={{ type: 'spring', stiffness: 400, damping: 30 }}>
      <audio ref={el} src={url} preload="none" onPlay={() => setPlaying(true)} onPause={() => setPlaying(false)}
        onEnded={() => { setPlaying(false); setTime(0); }} onTimeUpdate={(e) => setTime(e.currentTarget.currentTime)} />
      <motion.span layout className="voice-btn">{playing ? <Pause size={open ? 16 : 11} color="#fff" /> : <Play size={open ? 16 : 11} color="#fff" />}</motion.span>
      <motion.span layout className="voice-body">
        <span className="voice-bars">
          {(open ? bars : bars.slice(0, 12)).map((h, i, arr) => (
            <span key={i} style={{ height: open ? h : h / 2, opacity: i / arr.length < progress ? 1 : 0.45, background: i / arr.length < progress ? 'var(--pink)' : 'var(--gray-500)' }} />
          ))}
        </span>
        {open ? (
          <span className="voice-times mono"><span>{clock(time)}</span><span>{clock(duration)}</span></span>
        ) : null}
      </motion.span>
      {!open && <span className="mono voice-len">{clock(duration)}</span>}
    </motion.div>
  );
}

// A text box that grows with its content so the whole page scrolls as one.
function AutoTextarea({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    const t = ref.current;
    if (t) { t.style.height = 'auto'; t.style.height = t.scrollHeight + 'px'; }
  }, [value]);
  return <textarea ref={ref} className="entry-text" value={value} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} />;
}
