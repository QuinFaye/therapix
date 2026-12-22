// Records the microphone and, where the browser supports it, writes a live
// transcript while you talk. Also reports the mic level for the waveform.
import { useCallback, useEffect, useRef, useState } from 'react';

type Status = 'idle' | 'starting' | 'recording' | 'paused' | 'error';

// The browser's built-in speech recognition (Chrome, Edge, Safari).
// Note: some browsers send the audio to their own servers to do this.
// A later step swaps it for Whisper running on the phone.
type SR = {
  continuous: boolean; interimResults: boolean; lang: string;
  start(): void; stop(): void; abort(): void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};
const SpeechRecognition: (new () => SR) | undefined =
  (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
export const liveTextSupported = !!SpeechRecognition;

// In the home-screen app, iPhones sometimes end the recording mic the moment
// live text starts. When that happens, that one recording carries on voice only.

// A short log of what the microphone and live text are doing, shown when you tap
// the timer. Used to track down problems that only happen on a specific phone.
export const micLog: string[] = [];
const t0 = Date.now();
export function log(msg: string) {
  micLog.push(`${((Date.now() - t0) / 1000).toFixed(1)}s ${msg}`);
  if (micLog.length > 60) micLog.shift();
}

export function useRecorder() {
  const [status, setStatus] = useState<Status>('idle');
  const [finalText, setFinalText] = useState('');
  const [interim, setInterim] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0); // 0 to 1
  const [liveText, setLiveText] = useState(liveTextSupported); // false if the browser blocks it
  const [errorMsg, setErrorMsg] = useState('');

  const media = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<SR | null>(null);
  const wantListening = useRef(false);
  const timer = useRef<number>(0);
  const raf = useRef<number>(0);
  const audioCtx = useRef<AudioContext | null>(null);
  const skipLive = useRef(false);
  const liveStartedAt = useRef(0);
  // Goes up each time a recording starts or closes, so leftovers from an old one
  // can tell they're out of date and don't switch the mic back on.
  const session = useRef(0);

  const startListening = useCallback(() => {
    if (!SpeechRecognition || skipLive.current) return;
    liveStartedAt.current = Date.now();
    const r = new SpeechRecognition();
    log('live text: starting');
    // If this listener was already told to stop but is only now starting up,
    // shut it down so it can't grab the microphone from the recorder.
    const zombieCheck = (what: string) => () => {
      if (rec.current !== r) { log('old live text woke up, stopping it'); try { r.abort(); } catch { /* ignore */ } }
      else log('live text: ' + what);
    };
    (r as any).onstart = zombieCheck('started');
    (r as any).onaudiostart = zombieCheck('hearing audio');
    r.continuous = true;
    r.interimResults = true;
    r.lang = navigator.language || 'en-US';
    r.onresult = (e) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
        if (res.isFinal) log('live text: got words');
        if (res.isFinal) setFinalText((t) => (t + ' ' + res[0].transcript).trim());
        else live += res[0].transcript;
      }
      setInterim(live);
    };
    // Browsers stop listening after a pause in speech, so restart while recording.
    // Restart gently: if it keeps failing straight away, give up instead of
    // looping, which would freeze the screen and fight the recorder for the mic.
    let fails = 0;
    let startedAt = Date.now();
    r.onend = () => {
      // Only the newest listener may restart. Without this check, an old listener
      // that finishes late (common on iPhone) restarts itself and grabs the mic.
      log('live text: ended');
      if (!wantListening.current || rec.current !== r) return;
      fails = Date.now() - startedAt < 1500 ? fails + 1 : 0;
      if (fails >= 3) { wantListening.current = false; setLiveText(false); return; }
      window.setTimeout(() => {
        if (!wantListening.current || rec.current !== r) return;
        startedAt = Date.now();
        try { r.start(); } catch { /* already started */ }
      }, 250);
    };
    r.onerror = (e) => {
      log('live text error: ' + e.error);
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) {
        wantListening.current = false;
        setLiveText(false);
      }
    };
    rec.current = r;
    wantListening.current = true;
    try { r.start(); } catch { /* ignore */ }
  }, []);

  // Stops live text. Resolves once the phone has really let go of it (or after
  // a short wait), so a new microphone isn't requested while it's still busy.
  const stopListening = useCallback(() => {
    wantListening.current = false;
    const r = rec.current;
    rec.current = null;
    setInterim('');
    if (!r) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const done = () => { window.clearTimeout(t); resolve(); };
      const t = window.setTimeout(done, 900);
      r.onresult = null; r.onerror = null;
      r.onend = done;
      // abort() lets go of the microphone straight away; stop() can hold on to it.
      try { r.abort(); } catch { done(); }
    });
  }, []);

  const startClock = () => {
    window.clearInterval(timer.current);
    timer.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
  };

  const startRef = useRef<(attempt?: number) => Promise<void>>(async () => {});

  const start = useCallback(async (attempt = 0) => {
    const mine = ++session.current;
    setStatus('starting');
    setErrorMsg('');
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('This browser can\u2019t record audio.');
      }
      log('mic: asking');
      const asked = navigator.mediaDevices.getUserMedia({ audio: true });
      // If the phone never answers, say so instead of waiting forever.
      let waiting = 0;
      const s = await Promise.race([
        asked,
        new Promise<never>((_, reject) => {
          waiting = window.setTimeout(() => reject(new Error('Your phone didn\u2019t switch the microphone on. Tap Try again.')), 15000);
        }),
      ]).catch((err) => {
        asked.then((late) => late.getTracks().forEach((t) => t.stop()), () => {});
        throw err;
      }).finally(() => window.clearTimeout(waiting));
      if (session.current !== mine) { s.getTracks().forEach((t) => t.stop()); return; } // closed while waiting
      const tr = s.getAudioTracks()[0];
      log(`mic: got it (${tr?.readyState}${tr?.muted ? ', muted' : ''})`);
      stream.current = s;
      chunks.current = [];
      const m = new MediaRecorder(s);
      let gotSound = false;
      m.ondataavailable = (e) => {
        log(`recorder: ${e.data.size} bytes`);
        if (e.data.size) { chunks.current.push(e.data); gotSound = true; }
      };
      m.onerror = (e) => log('recorder error: ' + ((e as any).error?.name || 'unknown'));
      m.start(1000);
      log(`recorder: started (${m.mimeType || 'default'})`);
      media.current = m;

      // Sometimes the iPhone hands over a "dead" mic that never sends any sound.
      // If no sound arrives in the first few seconds, quietly swap in a fresh mic.
      const replaceIfDead = async (why: string) => {
        if (session.current !== mine || gotSound || media.current !== m || m.state === 'paused') return;
        media.current = null; // so this only runs once per mic
        m.ondataavailable = null;
        try { m.stop(); } catch { /* already stopped */ }
        cancelAnimationFrame(raf.current);
        window.clearInterval(timer.current);
        s.getTracks().forEach((t) => t.stop());
        if (audioCtx.current && audioCtx.current.state !== 'closed') audioCtx.current.close();
        audioCtx.current = null;
        setSeconds(0);
        await stopListening(); // wait until live text has fully let go
        if (session.current !== mine) return;
        if (attempt >= 3) {
          log('mic: still dead, giving up');
          setErrorMsg('Your iPhone didn\u2019t give Therapix a working microphone. Close Therapix fully, open it again and tap Try again.');
          setStatus('error');
          return;
        }
        log(`mic: ${why}, getting a fresh one`);
        startRef.current(attempt + 1);
      };
      window.setTimeout(() => replaceIfDead('no sound'), 2600);
      if (tr) {
        tr.onmute = () => log('mic: muted by phone');
        tr.onunmute = () => log('mic: unmuted');
        tr.onended = () => {
          log('mic: ended');
          // Ended right as live text started: they can't share the mic here.
          if (!skipLive.current && Date.now() - liveStartedAt.current < 2000) {
            log('live text knocked out the mic, recording voice only');
            skipLive.current = true;
            setLiveText(false);
          }
          replaceIfDead('ended');
        };
      }
      // The phone sometimes hands over a mic that is already switched off.
      if (tr?.readyState === 'ended') window.setTimeout(() => replaceIfDead('already off'), 0);

      // Mic level for the waveform
      const ctx = new AudioContext();
      ctx.resume().catch(() => {}); // phones start audio paused until told otherwise
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(s).connect(analyser);
      audioCtx.current = ctx;
      const data = new Uint8Array(analyser.fftSize);
      let lastTick = 0;
      const tick = (now: number) => {
        // About 15 updates a second is smooth enough and keeps the phone responsive.
        if (now - lastTick > 66) {
          lastTick = now;
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (const v of data) sum += ((v - 128) / 128) ** 2;
          setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
        }
        raf.current = requestAnimationFrame(tick);
      };
      raf.current = requestAnimationFrame(tick);

      startListening();
      startClock();
      setStatus('recording');
    } catch (err) {
      if (session.current !== mine) return;
      const name = (err as Error)?.name;
      log('mic error: ' + name + ' ' + (err as Error)?.message);
      setErrorMsg(
        name === 'NotAllowedError'
          ? 'Therapix isn\u2019t allowed to use your microphone. Allow it in your phone\u2019s settings, then tap Try again.'
          : name === 'NotFoundError'
            ? 'No microphone was found.'
            : (err as Error)?.message || 'The microphone couldn\u2019t start.',
      );
      setStatus('error');
    }
  }, [startListening, stopListening]);

  startRef.current = start;

  const pause = useCallback(() => {
    if (media.current?.state === 'recording') media.current.pause();
    stopListening();
    window.clearInterval(timer.current);
    setLevel(0);
    setStatus('paused');
  }, [stopListening]);

  const resume = useCallback(() => {
    if (media.current?.state === 'paused') media.current.resume();
    startListening();
    startClock();
    setStatus('recording');
  }, [startListening]);

  const cleanup = useCallback(() => {
    session.current++;
    stopListening();
    window.clearInterval(timer.current);
    cancelAnimationFrame(raf.current);
    stream.current?.getTracks().forEach((t) => t.stop());
    stream.current = null;
    if (audioCtx.current && audioCtx.current.state !== 'closed') audioCtx.current.close();
    audioCtx.current = null;
  }, [stopListening]);

  // Ends the recording and hands back the audio and text.
  const finish = useCallback(
    () =>
      new Promise<{ audio: Blob; text: string; duration: number }>((resolve) => {
        const m = media.current;
        let finished = false;
        const done = () => {
          if (finished) return;
          finished = true;
          const type = m?.mimeType || 'audio/webm';
          resolve({ audio: new Blob(chunks.current, { type }), text: (finalText + ' ' + interim).trim(), duration: seconds });
          cleanup();
        };
        if (m && m.state !== 'inactive') {
          m.onstop = done;
          // iPhones sometimes never confirm the stop. Carry on with what was recorded.
          window.setTimeout(done, 2500);
          try { m.stop(); } catch { done(); }
        } else done();
      }),
    [cleanup, finalText, interim, seconds],
  );

  // Throw everything away and start again.
  const retry = useCallback(async () => {
    if (media.current && media.current.state !== 'inactive') media.current.stop();
    media.current = null;
    cleanup();
    setFinalText(''); setInterim(''); setSeconds(0);
    await start();
  }, [cleanup, start]);

  useEffect(() => () => { media.current?.state !== 'inactive' && media.current?.stop(); cleanup(); }, [cleanup]);

  return { status, finalText, interim, seconds, level, liveText, errorMsg, start, pause, resume, finish, retry, cancel: cleanup };
}
