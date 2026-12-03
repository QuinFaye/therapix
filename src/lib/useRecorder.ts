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

// Opened from the iPhone home screen (not in Safari)?
const standalone =
  (navigator as any).standalone === true || window.matchMedia?.('(display-mode: standalone)').matches;
// In the home-screen app, iPhones end the recording mic the moment live text
// starts. Once we've seen that happen, we remember it and record voice only.
const CONFLICT_KEY = 'therapix:liveTextKillsMic';
const knownConflict = () => { try { return standalone && localStorage.getItem(CONFLICT_KEY) === '1'; } catch { return false; } };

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
  const [liveText, setLiveText] = useState(liveTextSupported && !knownConflict()); // false if the browser blocks it
  const [errorMsg, setErrorMsg] = useState('');

  const media = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<SR | null>(null);
  const wantListening = useRef(false);
  const timer = useRef<number>(0);
  const raf = useRef<number>(0);
  const audioCtx = useRef<AudioContext | null>(null);
  const skipLive = useRef(knownConflict());
  const liveStartedAt = useRef(0);

  const startListening = useCallback(() => {
    if (!SpeechRecognition || skipLive.current) return;
    liveStartedAt.current = Date.now();
    const r = new SpeechRecognition();
    log('live text: starting');
    (r as any).onstart = () => log('live text: started');
    (r as any).onaudiostart = () => log('live text: hearing audio');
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

  const stopListening = useCallback(() => {
    wantListening.current = false;
    const r = rec.current;
    rec.current = null;
    if (r) {
      // abort() lets go of the microphone straight away; stop() can hold on to it
      // for a while on iPhone, which blocked the next recording.
      r.onresult = null; r.onend = null; r.onerror = null;
      try { r.abort(); } catch { /* already stopped */ }
    }
    setInterim('');
  }, []);

  const startClock = () => {
    window.clearInterval(timer.current);
    timer.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
  };

  const startRef = useRef<(attempt?: number) => Promise<void>>(async () => {});

  const start = useCallback(async (attempt = 0) => {
    setStatus('starting');
    setErrorMsg('');
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('This browser can\u2019t record audio.');
      }
      log('mic: asking');
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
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
      const replaceIfDead = (why: string) => {
        if (gotSound || media.current !== m || m.state === 'paused' || attempt >= 2) return;
        log(`mic: ${why}, getting a fresh one`);
        m.ondataavailable = null;
        try { m.stop(); } catch { /* already stopped */ }
        stopListening();
        cancelAnimationFrame(raf.current);
        window.clearInterval(timer.current);
        s.getTracks().forEach((t) => t.stop());
        if (audioCtx.current && audioCtx.current.state !== 'closed') audioCtx.current.close();
        audioCtx.current = null;
        setSeconds(0);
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
            if (standalone) try { localStorage.setItem(CONFLICT_KEY, '1'); } catch { /* ignore */ }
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
        const done = () => {
          const type = m?.mimeType || 'audio/webm';
          resolve({ audio: new Blob(chunks.current, { type }), text: (finalText + ' ' + interim).trim(), duration: seconds });
          cleanup();
        };
        if (m && m.state !== 'inactive') { m.onstop = done; m.stop(); } else done();
      }),
    [cleanup, finalText, interim, seconds],
  );

  // Throw everything away and start again.
  const retry = useCallback(async () => {
    media.current?.stop();
    cleanup();
    setFinalText(''); setInterim(''); setSeconds(0);
    await start();
  }, [cleanup, start]);

  useEffect(() => () => { media.current?.state !== 'inactive' && media.current?.stop(); cleanup(); }, [cleanup]);

  return { status, finalText, interim, seconds, level, liveText, errorMsg, start, pause, resume, finish, retry, cancel: cleanup };
}
