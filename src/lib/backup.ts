// Backup and restore. A backup is one file holding every entry, recordings
// included, so it can move to a new phone or survive the app being deleted.
// The file isn't locked or encrypted: anyone who opens it can read the entries.
import { listEntries, saveEntry, type Entry } from './db';

type Saved = Omit<Entry, 'audio'> & { audio?: { type: string; data: string } };

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

function fromBase64(data: string, type: string) {
  const raw = atob(data);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return new Blob([bytes], { type });
}

export async function makeBackup() {
  const entries = await listEntries();
  let missing = 0; // recordings the phone couldn't read back
  // Built in pieces, one entry at a time, so long recordings don't fill the memory.
  const parts: BlobPart[] = ['{"app":"therapix","version":1,"entries":['];
  for (const [i, { audio, ...rest }] of entries.entries()) {
    const saved: Saved = rest;
    if (audio) {
      try { saved.audio = { type: audio.type, data: await toBase64(audio) }; } catch { missing++; }
    }
    parts.push(new Blob([(i ? ',' : '') + JSON.stringify(saved)]));
  }
  parts.push(']}');
  const d = new Date();
  const day = [d.getFullYear(), d.getMonth() + 1, d.getDate()].map((n) => String(n).padStart(2, '0')).join('-');
  return { file: new File(parts, `therapix-backup-${day}.json`, { type: 'application/json' }), count: entries.length, missing };
}

// Opens the phone's share sheet ("Save to Files"), or downloads where there isn't one.
// Returns false if the share sheet was closed without saving.
export async function handOver(file: File): Promise<boolean> {
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (err) {
      if ((err as Error)?.name === 'AbortError') return false;
      // Sharing isn't allowed here, so download it instead.
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = file.name;
  a.click();
  window.setTimeout(() => URL.revokeObjectURL(url), 60000);
  return true;
}

// Adds entries from a backup. Anything already on this phone is left as it is.
export async function restoreBackup(file: File) {
  const data = JSON.parse(await file.text());
  if (data?.app !== 'therapix' || !Array.isArray(data.entries)) throw new Error('Not a Therapix backup');
  const valid = (e: Saved) => typeof e?.id === 'string' && typeof e.createdAt === 'number' && typeof e.title === 'string' && typeof e.text === 'string';
  if (!data.entries.every(valid)) throw new Error('Damaged backup');
  // Read every recording before saving anything, so a damaged file changes nothing.
  const entries: Entry[] = (data.entries as Saved[]).map(({ audio, ...rest }) => ({
    ...rest, ...(audio ? { audio: fromBase64(audio.data, audio.type) } : {}),
  }));
  const have = new Set((await listEntries()).map((e) => e.id));
  const fresh = entries.filter((e) => !have.has(e.id));
  for (const e of fresh) await saveEntry(e);
  return { added: fresh.length, already: entries.length - fresh.length };
}
