import { useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useMotionValue, animate } from 'framer-motion';
import type { Entry } from '../lib/db';
import { groupByDay, monthLabel } from '../lib/dates';
import type { Route } from '../App';
import StickyNote from '../components/StickyNote';
import BackupSheet from '../components/BackupSheet';
import { Close, Download, Upload, EyeOff, Eye, Mic, More, Pen, Plus, Search } from '../components/Icons';
import './Home.css';

type Props = { entries: Entry[]; loadFailed: boolean; refresh: () => void; go: (r: Route) => void };

export default function Home({ entries, loadFailed, refresh, go }: Props) {
  const [hidden, setHidden] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [sheet, setSheet] = useState<'backup' | 'restore' | null>(null);
  const [query, setQuery] = useState<string | null>(null); // null = search closed

  const shown = useMemo(() => {
    if (!query) return entries;
    const q = query.toLowerCase();
    return entries.filter((e) => (e.title + ' ' + e.text).toLowerCase().includes(q));
  }, [entries, query]);
  const groups = groupByDay(shown);

  return (
    <div className="screen home">
      <header className="top-bar">
        <span className="icon-btn" aria-hidden />
        <span className="wordmark">therapix</span>
        <div className="top-actions">
          <button className="icon-btn" aria-label="Search" onClick={() => setQuery(query === null ? '' : null)}>
            <Search size={20} />
          </button>
          <button className={`icon-btn ${menuOpen ? 'is-on' : ''}`} aria-label="Menu" onClick={() => setMenuOpen(!menuOpen)}>
            <More size={22} stroke={2.6} />
          </button>
        </div>
      </header>

      <AnimatePresence>
        {menuOpen && (
          <>
            <div className="scrim" onClick={() => setMenuOpen(false)} />
            <motion.div className="menu" initial={{ opacity: 0, scale: 0.95, y: -6 }} animate={{ opacity: 1, scale: 1, y: 0 }} exit={{ opacity: 0, scale: 0.95, y: -6 }}>
              <button onClick={() => { setHidden(!hidden); setMenuOpen(false); }}>
                {hidden ? <Eye size={18} /> : <EyeOff size={18} />} {hidden ? 'Show content' : 'Hide content'}
              </button>
              <button onClick={() => { setSheet('backup'); setMenuOpen(false); }}><Download size={18} /> Back up</button>
              <button onClick={() => { setSheet('restore'); setMenuOpen(false); }}><Upload size={18} /> Restore</button>
              <button disabled>Profile <span className="soon">soon</span></button>
              <button disabled>Settings <span className="soon">soon</span></button>
              <p className="version mono">
                Version {new Date(__BUILD_TIME__).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}
              </p>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {sheet && <BackupSheet key={sheet} mode={sheet} onClose={() => setSheet(null)} onRestored={refresh} />}
      </AnimatePresence>

      <main className="home-scroll">
        {query === null ? (
          <h1 className="month">
            {monthLabel()} {hidden && <EyeOff size={16} color="var(--gray-500)" />}
          </h1>
        ) : (
          <input className="search" autoFocus placeholder="Search your entries" value={query} onChange={(e) => setQuery(e.target.value)} />
        )}

        {groups.length === 0 && (
          <p className="empty">{loadFailed ? 'Your entries couldn\u2019t be opened. Close Therapix fully and open it again.' : query ? 'Nothing matches that.' : 'No entries yet. Tap + to talk or write.'}</p>
        )}

        {groups.map(([label, items]) => (
          <DayRow key={label} label={label} items={items} hidden={hidden} go={go} />
        ))}
        <div style={{ height: 160 }} />
      </main>

      <div className="cloud" />

      {/* Add button: tap to show Talk and Write around it */}
      <div className="add-wrap">
        <AnimatePresence>
          {addOpen && (
            <>
              <motion.button className="add-option talk" aria-label="Talk"
                initial={{ x: 0, y: 0, scale: 0.3, opacity: 0 }} animate={{ x: -81, y: -29, scale: 1, opacity: 1 }} exit={{ x: 0, y: 0, scale: 0.3, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22 }}
                onClick={() => { setAddOpen(false); go({ name: 'record' }); }}>
                <Mic size={22} color="#fff" />
              </motion.button>
              <motion.button className="add-option write" aria-label="Write"
                initial={{ x: 0, y: 0, scale: 0.3, opacity: 0 }} animate={{ x: -22, y: -83, scale: 1, opacity: 1 }} exit={{ x: 0, y: 0, scale: 0.3, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 420, damping: 22, delay: 0.04 }}
                onClick={() => { setAddOpen(false); go({ name: 'write' }); }}>
                <Pen size={22} />
              </motion.button>
            </>
          )}
        </AnimatePresence>
        <motion.button className="add-btn" aria-label={addOpen ? 'Close' : 'Add entry'} whileTap={{ scale: 0.92 }} onClick={() => setAddOpen(!addOpen)}>
          {addOpen ? <Close size={26} color="#fff" stroke={2.2} /> : <Plus size={26} color="#fff" stroke={2.2} />}
        </motion.button>
      </div>
    </div>
  );
}

// One day section: a heading and a sideways-scrolling row of notes.
function DayRow({ label, items, hidden, go }: { label: string; items: Entry[]; hidden: boolean; go: (r: Route) => void }) {
  const wobble = useMotionValue(0);
  const last = useRef({ x: 0, t: 0 });

  // Turn scroll speed into a small tilt, then let it spring back to 0.
  const onScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const x = e.currentTarget.scrollLeft;
    const t = performance.now();
    const speed = (x - last.current.x) / Math.max(16, t - last.current.t);
    last.current = { x, t };
    wobble.set(Math.max(-7, Math.min(7, speed * 6)));
    animate(wobble, 0, { duration: 0.35, delay: 0.05 });
  };

  return (
    <section className="day">
      <h2>{label} <span className="mono count">{items.length}</span></h2>
      <div className="day-row" onScroll={onScroll}>
        {items.map((entry, i) => (
          <StickyNote key={entry.id} entry={entry} index={i} hidden={hidden} wobble={wobble}
            onOpen={() => go({ name: 'entry', id: entry.id })} />
        ))}
      </div>
    </section>
  );
}
