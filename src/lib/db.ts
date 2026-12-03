// Everything is stored on this device only, in the browser's IndexedDB.
// Nothing is sent to a server.
import { get, set, del, keys } from 'idb-keyval';

export type Entry = {
  id: string;
  createdAt: number; // milliseconds since 1970
  title: string;
  text: string;
  audio?: Blob; // only for entries made by talking
  duration?: number; // seconds of audio
};

const PREFIX = 'entry:';

export async function listEntries(): Promise<Entry[]> {
  const all = (await keys()).filter((k) => String(k).startsWith(PREFIX));
  const entries = await Promise.all(all.map((k) => get<Entry>(k)));
  return (entries.filter(Boolean) as Entry[]).sort((a, b) => b.createdAt - a.createdAt);
}

export const getEntry = (id: string) => get<Entry>(PREFIX + id);
export const saveEntry = (e: Entry) => set(PREFIX + e.id, e);
export const deleteEntry = (id: string) => del(PREFIX + id);

export const newId = () => crypto.randomUUID();

// Until AI titles exist, the title is the first few words of what was said.
export function titleFrom(text: string) {
  const words = text.trim().split(/\s+/).slice(0, 4).join(' ');
  return words ? words.replace(/[.,!?;:]+$/, '') : 'Untitled';
}
