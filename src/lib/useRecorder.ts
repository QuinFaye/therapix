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

// On phones, the browser's live speech recognition and the voice recorder fight
// over the microphone, and the recorder ends up with silence. So on phones we
// only record your voice, and the text is added afterwards (next update).
export const isPhone =
  /Android|iPhone|iPad|iPod/i.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// A short technical note about the last recording, shown if nothing was captured,
// so problems on a specific phone can be tracked down.
export let lastInfo = '';

export function useRecorder() {
  const [status, setStatus] = useState<Status>('idle');
  const [finalText, setFinalText] = useState('');
  const [interim, setInterim] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0); // 0 to 1
  const [liveText, setLiveText] = useState(liveTextSupported && !isPhone); // false if the browser blocks it
  const [errorMsg, setErrorMsg] = useState('');

  const media = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<SR | null>(null);
  const wantListening = useRef(false);
  const timer = useRef<number>(0);
  const raf = useRef<number>(0);
  const audioCtx = useRef<AudioContext | null>(null);

  const startListening = useCallback(() => {
    if (!SpeechRecognition || isPhone) return;
    const r = new SpeechRecognition();
    r.continuous = true;
    r.interimResults = true;
    r.lang = navigator.language || 'en-US';
    r.onresult = (e) => {
      let live = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i];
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
      if (!wantListening.current) return;
      fails = Date.now() - startedAt < 1500 ? fails + 1 : 0;
      if (fails >= 3) { wantListening.current = false; setLiveText(false); return; }
      window.setTimeout(() => {
        if (!wantListening.current) return;
        startedAt = Date.now();
        try { r.start(); } catch { /* already started */ }
      }, 250);
    };
    r.onerror = (e) => {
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
    rec.current?.stop();
    setInterim('');
  }, []);

  const startClock = () => {
    window.clearInterval(timer.current);
    timer.current = window.setInterval(() => setSeconds((s) => s + 1), 1000);
  };

  const start = useCallback(async () => {
    setStatus('starting');
    setErrorMsg('');
    try {
      if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
        throw new Error('This browser can\u2019t record audio.');
      }
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      chunks.current = [];
      const m = new MediaRecorder(s);
      m.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      // No time slices: some phones (older iPhones) return empty pieces when
      // asked for audio every second, so we collect it all when recording stops.
      m.start();
      media.current = m;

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
      setErrorMsg(
        name === 'NotAllowedError'
          ? 'Therapix isn\u2019t allowed to use your microphone. Allow it in your phone\u2019s settings, then tap Try again.'
          : name === 'NotFoundError'
            ? 'No microphone was found.'
            : (err as Error)?.message || 'The microphone couldn\u2019t start.',
      );
      setStatus('error');
    }
  }, [startListening]);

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
    if (audioCtx.current && audioCtx.current.state !== 'closed') audioCtx.current.close();
  }, [stopListening]);

  // Ends the recording and hands back the audio and text.
  const finish = useCallback(
    () =>
      new Promise<{ audio: Blob; text: string; duration: number }>((resolve) => {
        const m = media.current;
        const done = () => {
          const type = m?.mimeType || chunks.current[0]?.type || 'audio/mp4';
          const track = stream.current?.getAudioTracks()[0];
          lastInfo = `mic ${track ? track.readyState + (track.muted ? ', muted' : '') : 'none'} · ${chunks.current.length} pieces · ${chunks.current.reduce((n, c) => n + c.size, 0)} bytes · ${type || 'no type'}`;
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
