import { motion, useSpring, useTransform, type MotionValue } from 'framer-motion';
import type { Entry } from '../lib/db';
import { clock, timeLabel } from '../lib/dates';
import './StickyNote.css';

const TILTS = [-2.5, 2, -1.5, 2.5, -2];

type Props = {
  entry: Entry;
  index: number;
  hidden: boolean;
  wobble: MotionValue<number>; // how hard the row is being scrolled
  onOpen: () => void;
};

export default function StickyNote({ entry, index, hidden, wobble, onOpen }: Props) {
  const base = TILTS[index % TILTS.length];
  // Each note follows the scroll wobble on its own spring, alternating direction,
  // so the row flutters a little and settles back when you stop.
  const target = useTransform(wobble, (w) => base + (index % 2 ? -w : w));
  const rotate = useSpring(target, { stiffness: 260, damping: 9, mass: 0.6 });

  return (
    <motion.button
      className={`note ${hidden ? 'is-hidden' : ''}`}
      style={{ rotate, marginTop: index % 2 ? 6 : 0 }}
      whileTap={{ scale: 0.96 }}
      onClick={onOpen}
    >
      <span className="note-tape" />
      <span className="note-title">{entry.title}</span>
      <span className="note-snippet">{entry.text || 'Nothing written yet.'}</span>
      <span className="note-foot mono">
        <span>{timeLabel(entry.createdAt)}</span>
        {entry.duration ? <span>{clock(entry.duration)}</span> : null}
      </span>
    </motion.button>
  );
}
