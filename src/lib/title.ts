// Makes a short, natural title for an entry from what was said or written.
// It runs entirely on the phone: no AI service, no internet, no cost.
//
// How it decides, in order:
// 1. If you say what the entry is about ("I want to talk about the rent plan"),
//    it uses that ("Rent plan").
// 2. Otherwise, if a pair of words keeps coming up ("content ideas"), it uses that.
// 3. Otherwise, it takes the two words you used most ("Gym & motivation").
// 4. As a last resort, the start of the first sentence, minus filler words.

const FILLER = /^(?:(?:okay|ok|so|um+|uh+|erm|like|yeah|yes|alright|right|well|hi|hey|hello|anyway|basically|honestly|today|tonight|this morning)[\s,.!]+)+/i;

const STOP = new Set(('a an the and or but if then so as at by for from in into of on onto to with without about above after again ' +
  'against all am are aren\'t be because been before being below between both can could did do does doing down during each few ' +
  'further had has have having he her here hers herself him himself his how i i\'m i\'ve i\'ll i\'d im ive me more most my myself ' +
  'no nor not now off once only other our ours ourselves out over own same she should some such than that that\'s their theirs them ' +
  'themselves there these they this those through too under until up very was we were what when where which while who whom why will ' +
  'would you your yours yourself yourselves it it\'s its itself just really actually like um uh okay ok yeah yes also maybe kind sort ' +
  'thing things stuff gonna wanna gotta lot lots get got going go want think know mean feel felt say said let let\'s make made need ' +
  'today tomorrow yesterday tonight morning day week time something anything everything nothing one two first second third even still ' +
  'much many way back well right good bad new old little bit pretty probably keep keeps kept try trying talk talking am').split(' '));

const ABOUT = /\b(?:talk(?:ing)?|think(?:ing)?|thoughts?|write|writing|vent(?:ing)?|update)\s+(?:about|on)\s+([^.,!?;:\n]+)/i;

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const words = (s: string) => s.toLowerCase().match(/[a-z][a-z']*/g) ?? [];
const isKey = (w: string) => w.length > 2 && !STOP.has(w);

function trimPhrase(p: string, max = 4) {
  const w = p.trim().split(/\s+/).filter(Boolean);
  // Drop leading "the / my / a" and trailing small words.
  while (w.length && STOP.has(w[0].toLowerCase())) w.shift();
  const out = w.slice(0, max);
  while (out.length > 1 && STOP.has(out[out.length - 1].toLowerCase())) out.pop();
  return out.join(' ');
}

export function makeTitle(text: string): string {
  const clean = text.trim();
  if (!clean) return 'Untitled';

  // 1. "I want to talk about X"
  const about = clean.match(ABOUT);
  if (about) {
    const t = trimPhrase(about[1], 4);
    if (t && words(t).some(isKey)) return cap(t.toLowerCase());
  }

  const all = words(clean);

  // 2. A repeated pair of meaningful words
  const pairs = new Map<string, number>();
  for (let i = 0; i < all.length - 1; i++) {
    if (isKey(all[i]) && isKey(all[i + 1])) {
      const k = all[i] + ' ' + all[i + 1];
      pairs.set(k, (pairs.get(k) ?? 0) + 1);
    }
  }
  const bestPair = [...pairs].sort((a, b) => b[1] - a[1])[0];
  if (bestPair && bestPair[1] >= 2) return cap(bestPair[0]);

  // 3. The two most-used meaningful words (needs a bit of text to be reliable)
  if (all.length >= 25) {
    const count = new Map<string, number>();
    for (const w of all) if (isKey(w)) count.set(w.replace(/s$/, ''), (count.get(w.replace(/s$/, '')) ?? 0) + 1);
    const top = [...count].sort((a, b) => b[1] - a[1]).filter(([, n]) => n >= 2);
    if (top.length >= 2) return cap(`${top[0][0]} & ${top[1][0]}`);
    if (top.length === 1) return cap(top[0][0]);
  }

  // 4. Start of the first phrase, without filler
  const first = clean.split(/[.,!?;:\n]/)[0].replace(FILLER, '').replace(FILLER, '');
  const t = trimPhrase(first, 5);
  if (t.split(' ').length >= 2) return cap(t);
  // Too short to make sense alone: use the first meaningful thing mentioned.
  const thing = all.find((w) => isKey(w) && !/(?:ed|ing)$/.test(w));
  if (thing) return cap(thing);
  return t ? cap(t) : 'Untitled';
}
