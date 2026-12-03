// Records the microphone and, where the browser supports it, writes a live
// transcript while you talk. Also reports the mic level for the waveform.
import { useCallback, useEffect, useRef, useState } from 'react';

type Status = 'idle' | 'recording' | 'paused' | 'error';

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

export function useRecorder() {
  const [status, setStatus] = useState<Status>('idle');
  const [finalText, setFinalText] = useState('');
  const [interim, setInterim] = useState('');
  const [seconds, setSeconds] = useState(0);
  const [level, setLevel] = useState(0); // 0 to 1

  const media = useRef<MediaRecorder | null>(null);
  const chunks = useRef<Blob[]>([]);
  const stream = useRef<MediaStream | null>(null);
  const rec = useRef<SR | null>(null);
  const wantListening = useRef(false);
  const timer = useRef<number>(0);
  const raf = useRef<number>(0);
  const audioCtx = useRef<AudioContext | null>(null);

  const startListening = useCallback(() => {
    if (!SpeechRecognition) return;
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
    r.onend = () => { if (wantListening.current) try { r.start(); } catch { /* already started */ } };
    r.onerror = () => {};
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
    try {
      const s = await navigator.mediaDevices.getUserMedia({ audio: true });
      stream.current = s;
      chunks.current = [];
      const m = new MediaRecorder(s);
      m.ondataavailable = (e) => e.data.size && chunks.current.push(e.data);
      m.start(1000);
      media.current = m;

      // Mic level for the waveform
      const ctx = new AudioContext();
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 512;
      ctx.createMediaStreamSource(s).connect(analyser);
      audioCtx.current = ctx;
      const data = new Uint8Array(analyser.fftSize);
      const tick = () => {
        analyser.getByteTimeDomainData(data);
        let sum = 0;
        for (const v of data) sum += ((v - 128) / 128) ** 2;
        setLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
        raf.current = requestAnimationFrame(tick);
      };
      tick();

      startListening();
      startClock();
      setStatus('recording');
    } catch {
      setStatus('error');
    }
  }, [startListening]);

  const pause = useCallback(() => {
    media.current?.pause();
    stopListening();
    window.clearInterval(timer.current);
    setLevel(0);
    setStatus('paused');
  }, [stopListening]);

  const resume = useCallback(() => {
    media.current?.resume();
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

  return { status, finalText, interim, seconds, level, start, pause, resume, finish, retry, cancel: cleanup };
}
