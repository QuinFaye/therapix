// Runs after every build. Each version's files get a new name, so a phone still
// holding an older page asks for files that no longer exist and shows nothing.
// This keeps a copy of the newest files at a fixed address, and vercel.json
// sends requests for missing old files there.
import { copyFileSync, mkdirSync, readFileSync } from 'node:fs';

const html = readFileSync('dist/index.html', 'utf8');
const js = html.match(/src="(\/assets\/index-[^"]+\.js)"/)?.[1];
const css = html.match(/href="(\/assets\/index-[^"]+\.css)"/)?.[1];
if (!js || !css) throw new Error('Could not find the built app files in dist/index.html');
mkdirSync('dist/latest', { recursive: true });
copyFileSync('dist' + js, 'dist/latest/app.js');
copyFileSync('dist' + css, 'dist/latest/app.css');
