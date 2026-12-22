// The app is a handful of screens. Instead of a router library, App keeps
// track of which screen is showing and passes "go to" functions down.
import { useCallback, useEffect, useState } from 'react';
import { AnimatePresence } from 'framer-motion';
import { listEntries, type Entry } from './lib/db';
import Home from './screens/Home';
import Record from './screens/Record';
import EntryScreen from './screens/Entry';
import Write from './screens/Write';

export type Route =
  | { name: 'home' }
  | { name: 'record' }
  | { name: 'write' }
  | { name: 'entry'; id: string };

export default function App() {
  const [route, setRoute] = useState<Route>({ name: 'home' });
  const [entries, setEntries] = useState<Entry[]>([]);

  const [loadFailed, setLoadFailed] = useState(false);

  const refresh = useCallback(() => listEntries().then(
    (list) => { setEntries(list); setLoadFailed(false); },
    () => setLoadFailed(true), // keep showing whatever was already loaded
  ), []);
  // Load at the start, and again whenever the app comes back from the background.
  useEffect(() => {
    refresh();
    const onShow = () => { if (document.visibilityState === 'visible') refresh(); };
    document.addEventListener('visibilitychange', onShow);
    return () => document.removeEventListener('visibilitychange', onShow);
  }, [refresh]);

  const go = (r: Route) => { refresh(); setRoute(r); };

  return (
    <div className="app">
      <Home entries={entries} loadFailed={loadFailed} refresh={refresh} go={go} />
      <AnimatePresence>
        {route.name === 'record' && <Record key="record" go={go} />}
        {route.name === 'write' && <Write key="write" go={go} />}
        {route.name === 'entry' && <EntryScreen key={route.id} id={route.id} go={go} />}
      </AnimatePresence>
    </div>
  );
}
