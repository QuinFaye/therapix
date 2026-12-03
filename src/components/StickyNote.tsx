import { motion, useSpring, useTransform, type MotionValue } from 'framer-motion';
import type { Entry } from '../lib/db';
import { clock, timeLabel } from '../lib/dates';
import './StickyNote.css';

const TILTS = [-2.5, 2, -1.5, 2.5, -2];

type Props = {
  entry: Entry;
  index: number;
  hidden: boolean;
  wobble: MotionValue<number>; // how fast the row is being scrolled, and which way
  onOpen: () => void;
};

// How the paper flutter works:
// - The note is taped at the top, so it swings from the top edge (transform-origin top).
// - When the row scrolls, the bottom of the note lifts towards you in 3D (rotateX),
//   then springs back and forth a few times like paper settling.
// - One bottom corner curls up, showing the darker back of the paper.
// A springy "flap" value (0 = flat, bigger = lifted) drives all of it.
export default function StickyNote({ entry, index, hidden, wobble, onOpen }: Props) {
  const base = TILTS[index % TILTS.length];
  const curlRight = index % 2 === 0; // alternate which corner lifts

  const strength = useTransform(wobble, (w) => Math.min(Math.abs(w), 8));
  // Low damping so it overshoots and flaps a few times before settling.
  const flap = useSpring(strength, { stiffness: 170, damping: 5, mass: 0.6 });
  const sway = useSpring(wobble, { stiffness: 200, damping: 8, mass: 0.6 });

  const rotateX = useTransform(flap, (f) => -f * 3.6); // bottom lifts towards you
  const rotate = useTransform(sway, (s) => base + s * 0.35);
  const rotateY = useTransform(sway, (s) => s * 1.6);
  const curl = useTransform(flap, (f) => Math.max(0, Math.min(52, f * 7)));
  const clipPath = useTransform(curl, (c) =>
    curlRight
      ? `polygon(0 0, 100% 0, 100% calc(100% - ${c}px), calc(100% - ${c}px) 100%, 0 100%)`
      : `polygon(0 0, 100% 0, 100% 100%, ${c}px 100%, 0 calc(100% - ${c}px))`,
  );
  const shade = useTransform(flap, (f) => Math.min(0.14, Math.max(0, f) * 0.03));

  return (
    <motion.button
      className={`note ${hidden ? 'is-hidden' : ''}`}
      style={{ rotate, rotateX, rotateY, transformPerspective: 500, marginTop: index % 2 ? 6 : 0 }}
      whileTap={{ scale: 0.96 }}
      onClick={onOpen}
    >
      <motion.span className="note-paper" style={{ clipPath }}>
        <span className="note-title">{entry.title}</span>
        <span className="note-snippet">{entry.text || 'Nothing written yet.'}</span>
        <span className="note-foot mono">
          <span>{timeLabel(entry.createdAt)}</span>
          {entry.duration ? <span>{clock(entry.duration)}</span> : null}
        </span>
        {/* Darkens slightly as the paper lifts, like it's catching less light */}
        <motion.span className="note-shade" style={{ opacity: shade }} />
      </motion.span>
      {/* The curled-up corner showing the back of the paper */}
      <motion.span className={`note-curl ${curlRight ? 'right' : 'left'}`} style={{ width: curl, height: curl }} />
      <span className="note-tape" />
    </motion.button>
  );
}
