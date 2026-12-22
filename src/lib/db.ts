// Everything is stored on this device only, in the browser's IndexedDB.
// Nothing is sent to a server.
import { get, set, del, keys, createStore } from 'idb-keyval';

export type Entry = {
  id: string;
  createdAt: number; // milliseconds since 1970
  title: string;
  text: string;
  audio?: Blob; // only for entries made by talking
  duration?: number; // seconds of audio
};

const PREFIX = 'entry:';

// iPhones sometimes drop the connection to storage while the app sits in the
// background, without telling the app. Every read and save after that fails or
// hangs. So if one goes wrong, open a fresh connection and try once more.
// (These are the library's default names, so existing entries stay where they are.)
const connect = () => createStore('keyval-store', 'keyval');
type Store = ReturnType<typeof connect>;
let store = connect();

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const t = window.setTimeout(() => reject(new Error('Storage took too long')), ms);
    p.then(resolve, reject).finally(() => window.clearTimeout(t));
  });
}

async function run<T>(job: (s: Store) => Promise<T>): Promise<T> {
  const used = store;
  try {
    return await withTimeout(job(used), 5000);
  } catch {
    if (store === used) store = connect();
    return withTimeout(job(store), 10000);
  }
}

export async function listEntries(): Promise<Entry[]> {
  const entries = await run(async (s) => {
    const all = (await keys(s)).filter((k) => String(k).startsWith(PREFIX));
    return Promise.all(all.map((k) => get<Entry>(k, s)));
  });
  return (entries.filter(Boolean) as Entry[]).sort((a, b) => b.createdAt - a.createdAt);
}

export const getEntry = (id: string) => run((s) => get<Entry>(PREFIX + id, s));
export const saveEntry = (e: Entry) => run((s) => set(PREFIX + e.id, e, s));
export const deleteEntry = (id: string) => run((s) => del(PREFIX + id, s));

export const newId = () => crypto.randomUUID();
