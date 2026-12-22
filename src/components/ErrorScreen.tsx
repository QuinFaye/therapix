// If something in the app crashes, React removes everything and leaves a white
// screen. This catches the crash and shows a way out instead.
import { Component, type ReactNode } from 'react';
import { handOver, makeBackup } from '../lib/backup';

type State = { error: Error | null; file: File | null; note: string };

export default class ErrorScreen extends Component<{ children: ReactNode }, State> {
  state: State = { error: null, file: null, note: '' };

  static getDerivedStateFromError(error: Error) { return { error }; }

  componentDidCatch() {
    // Get a backup ready straight away, so entries can be saved from here too.
    makeBackup().then(({ file, count }) => { if (count) this.setState({ file }); }, () => {});
  }

  render() {
    const { error, file, note } = this.state;
    if (!error) return this.props.children;
    return (
      <div className="boot">
        <p>Something went wrong. Your entries are still on this phone.</p>
        <button onClick={() => location.reload()}>Open again</button>
        {file && <button className="plain" onClick={() => handOver(file).catch(() => this.setState({ note: 'That didn’t save. Try again.' }))}>Back up entries</button>}
        {note && <p>{note}</p>}
        <small>{String(error.message || error)}</small>
      </div>
    );
  }
}
