# therapix

A cute voice and text diary. Talk or write, and every entry becomes a sticky note
on your board, grouped by day. Everything stays on your phone.

Design: Figma file "Voice diary MVP", section **Therapix v6 light**.

## Version 1 features

- Home board: the month, then Today, Yesterday and older days, each as a sideways row
  of taped sticky notes that flutter when you scroll them
- ⋯ menu with **Hide content**, which blurs every note for when you're in public
- Search across all entries
- **+** button that opens **Talk** and **Write**
- Talk: full-screen soft gradient, live transcript, pause, start over, and done
- Entry: tap the voice pill to play it back, edit the title and text, delete
- Back up and restore: save every entry, recordings included, to one file and bring it back
- Write: a plain title and text page

## How it's built

| Part | What it does |
| --- | --- |
| `src/App.tsx` | Decides which screen is showing |
| `src/screens/Home.tsx` | The sticky-note board, menu, search and add button |
| `src/screens/Record.tsx` | The talking screen |
| `src/screens/Entry.tsx` | Reading, playing and editing one entry |
| `src/screens/Write.tsx` | Writing an entry without voice |
| `src/components/StickyNote.tsx` | One note, including the flutter spring |
| `src/lib/useRecorder.ts` | Microphone recording, live transcript and mic level |
| `src/lib/db.ts` | Saving entries in the browser's on-device storage (IndexedDB) |
| `src/lib/backup.ts` | Making and restoring the backup file |
| `src/lib/dates.ts` | Today / Yesterday / weekday labels |
| `src/styles.css` | Colours and fonts, matching the Figma variables |

Built with React, TypeScript, Vite and Framer Motion.

## Run it

```bash
npm install
npm run dev
```

Open the address it prints.

To try it on your phone, deploy it for free on [Vercel](https://vercel.com):
import this repo, keep the default Vite settings, and deploy. Open the link on
your phone and use "Add to Home Screen" to install it like an app. The
microphone only works on a secure (https) link, which Vercel gives you.

## Privacy note

Entries and recordings are saved only in this browser on this device.
The live transcript uses the browser's built-in speech recognition, and some
browsers (like Chrome) process that speech on their own servers. Next step:
switch to Whisper running on the phone so nothing leaves the device.
