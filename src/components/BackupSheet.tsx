// The panel that slides up for "Back up" and "Restore".
import { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { handOver, makeBackup, restoreBackup } from '../lib/backup';
import './BackupSheet.css';

const plural = (n: number) => `${n} ${n === 1 ? 'entry' : 'entries'}`;

export default function BackupSheet({ mode, onClose, onRestored }: { mode: 'backup' | 'restore'; onClose: () => void; onRestored: () => void }) {
  const [text, setText] = useState(mode === 'backup' ? 'Getting your entries ready...' : 'Choose your Therapix backup file. Entries already on this phone stay as they are.');
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const picker = useRef<HTMLInputElement>(null);

  // The file is prepared first and saved on a second tap, because phones only
  // open the share sheet straight after a tap.
  useEffect(() => {
    if (mode !== 'backup') return;
    let open = true;
    makeBackup().then(({ file, count, missing }) => {
      if (!open) return;
      if (!count) { setText('There’s nothing to back up yet.'); return; }
      setFile(file);
      setText(`${plural(count)} ready. Save the file somewhere private, since anyone who opens it can read it.`
        + (missing ? ` ${missing} ${missing === 1 ? 'recording' : 'recordings'} couldn’t be read, so only the text is included.` : ''));
    }, () => { if (open) setText('Your entries couldn’t be read. Close Therapix fully, open it and try again.'); });
    return () => { open = false; };
  }, [mode]);

  const save = async () => {
    if (!file || busy) return;
    setBusy(true);
    try { if (await handOver(file)) setText('Check the file is where you saved it before you delete the app.'); }
    catch { setText('That didn’t save. Try again.'); }
    setBusy(false);
  };

  const restore = async (picked?: File) => {
    if (!picked) return;
    setBusy(true);
    setText('Bringing your entries back...');
    try {
      const { added, already } = await restoreBackup(picked);
      setText(`${plural(added)} restored.` + (already ? ` ${plural(already)} already here.` : ''));
    } catch (err) {
      const badFile = err instanceof SyntaxError || /backup/.test((err as Error)?.message) || (err as Error)?.name === 'InvalidCharacterError';
      setText(badFile ? 'That file isn’t a working Therapix backup. Nothing was changed.' : 'Some entries couldn’t be saved. Choose the file again to finish.');
    }
    onRestored();
    setBusy(false);
  };

  return (
    <>
      <motion.div className="sheet-scrim" onClick={onClose} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} />
      <motion.div className="sheet" role="dialog" aria-label={mode === 'backup' ? 'Back up' : 'Restore'}
        initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 380, damping: 38 }}>
        <h2>{mode === 'backup' ? 'Back up' : 'Restore'}</h2>
        <p role="status">{text}</p>
        {mode === 'backup'
          ? file && <button className="sheet-main" onClick={save} disabled={busy}>Save file</button>
          : <button className="sheet-main" onClick={() => picker.current?.click()} disabled={busy}>Choose file</button>}
        <button className="sheet-close" onClick={onClose}>Close</button>
        <input ref={picker} type="file" accept=".json,application/json" hidden
          onChange={(e) => { restore(e.target.files?.[0]); e.target.value = ''; }} />
      </motion.div>
    </>
  );
}
