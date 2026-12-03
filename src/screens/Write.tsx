import { useState } from 'react';
import { motion } from 'framer-motion';
import type { Route } from '../App';
import { newId, saveEntry } from '../lib/db';
import { makeTitle } from '../lib/title';
import { Back } from '../components/Icons';
import './Entry.css';

export default function Write({ go }: { go: (r: Route) => void }) {
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const empty = !title.trim() && !text.trim();

  const save = async () => {
    if (empty) return go({ name: 'home' });
    const id = newId();
    await saveEntry({ id, createdAt: Date.now(), title: title.trim() || makeTitle(text), text: text.trim() });
    go({ name: 'home' });
  };

  return (
    <motion.div className="screen write" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
      transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
      <header className="top-bar">
        <button className="icon-btn" aria-label="Back" onClick={() => go({ name: 'home' })}><Back /></button>
        <button className="write-done" onClick={save} disabled={empty}>Done</button>
      </header>
      <input className="write-title" placeholder="Title" value={title} onChange={(e) => setTitle(e.target.value)} />
      <textarea className="entry-text" style={{ flex: 1, overflow: 'auto' }} autoFocus placeholder="What's on your mind?"
        value={text} onChange={(e) => setText(e.target.value)} />
    </motion.div>
  );
}
