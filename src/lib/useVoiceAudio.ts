import { useCallback, useEffect, useRef, useState } from 'react';
import type { AssistantLanguage, VoicePreset } from './agriTypes.ts';

function pickSupportedAudioMime(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    if (MediaRecorder.isTypeSupported(type)) return type;
  }
  return 'audio/webm';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Failed to encode audio recording.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

export function useVoiceAudio() {
  // TTS playback state
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [loadingTtsId, setLoadingTtsId] = useState<string | null>(null);
  const [ttsError, setTtsError] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const ttsCacheRef = useRef<Map<string, string>>(new Map());

  // Mic recording & transcription state
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const stopSpeaking = useCallback(() => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
      audioRef.current = null;
    }
    setPlayingId(null);
  }, []);

  const speak = useCallback(
    async (id: string, text: string, voiceName: VoicePreset) => {
      const clean = text.trim();
      if (!clean) return;

      if (playingId === id) {
        stopSpeaking();
        return;
      }

      stopSpeaking();
      setTtsError(null);

      const cacheKey = `${id}::${voiceName}::${clean.slice(0, 64)}`;
      let audioDataUrl = ttsCacheRef.current.get(cacheKey);

      if (!audioDataUrl) {
        setLoadingTtsId(id);
        try {
          const response = await fetch('/api/agri/tts', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ text: clean, voiceName }),
          });
          const data = await response.json();
          if (!response.ok) {
            throw new Error(data.error || 'Voice playback failed.');
          }
          audioDataUrl = `data:${data.mimeType || 'audio/wav'};base64,${data.audioBase64}`;
          ttsCacheRef.current.set(cacheKey, audioDataUrl);
        } catch (err) {
          setTtsError(err instanceof Error ? err.message : 'Unable to generate speech.');
          setLoadingTtsId(null);
          return;
        }
        setLoadingTtsId(null);
      }

      const audio = new Audio(audioDataUrl);
      audioRef.current = audio;
      setPlayingId(id);

      audio.onended = () => {
        setPlayingId((curr) => (curr === id ? null : curr));
      };
      audio.onerror = () => {
        setPlayingId((curr) => (curr === id ? null : curr));
        setTtsError('Audio playback was blocked or failed on this device.');
      };

      try {
        await audio.play();
      } catch {
        setPlayingId(null);
        setTtsError('Tap Play Voice again to allow audio playback in this browser.');
      }
    },
    [playingId, stopSpeaking]
  );

  const cleanupMic = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (audioCtxRef.current) {
      void audioCtxRef.current.close();
      audioCtxRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    setAudioLevel(0);
  }, []);

  const startRecording = useCallback(
    async (
      language: AssistantLanguage,
      onTranscript: (transcript: string) => void
    ) => {
      setMicError(null);
      stopSpeaking();

      if (!navigator.mediaDevices?.getUserMedia) {
        setMicError('Microphone access is not supported in this browser.');
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        streamRef.current = stream;

        // Live audio level meter
        const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 256;
          source.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const tick = () => {
            analyser.getByteFrequencyData(dataArray);
            let sum = 0;
            for (let i = 0; i < dataArray.length; i++) sum += dataArray[i];
            const avg = sum / dataArray.length / 180;
            setAudioLevel(Math.min(1, avg));
            rafRef.current = window.requestAnimationFrame(tick);
          };
          tick();
        }

        const mimeType = pickSupportedAudioMime();
        const recorder = new MediaRecorder(stream, { mimeType });
        chunksRef.current = [];

        recorder.ondataavailable = (ev) => {
          if (ev.data.size > 0) chunksRef.current.push(ev.data);
        };

        recorder.onstop = async () => {
          cleanupMic();
          const blob = new Blob(chunksRef.current, { type: mimeType });
          if (blob.size < 400) {
            setMicError('Recording was too short. Hold or speak for at least 1 second.');
            return;
          }

          setIsTranscribing(true);
          try {
            const base64 = await blobToBase64(blob);
            const cleanMime = mimeType.split(';')[0] || 'audio/webm';
            const response = await fetch('/api/agri/transcribe', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                audioBase64: base64,
                mimeType: cleanMime,
                language,
              }),
            });
            const data = await response.json();
            if (!response.ok) {
              throw new Error(data.error || 'Speech transcription failed.');
            }
            if (typeof data.transcript === 'string' && data.transcript.trim()) {
              onTranscript(data.transcript.trim());
            }
          } catch (err) {
            setMicError(err instanceof Error ? err.message : 'Unable to transcribe audio.');
          } finally {
            setIsTranscribing(false);
          }
        };

        mediaRecorderRef.current = recorder;
        recorder.start();
        setIsRecording(true);
      } catch (err) {
        cleanupMic();
        setMicError(
          err instanceof Error && err.name === 'NotAllowedError'
            ? 'Microphone permission was denied. Enable microphone access in your browser bar.'
            : 'Unable to access microphone on this device.'
        );
      }
    },
    [cleanupMic, stopSpeaking]
  );

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  useEffect(() => {
    return () => {
      stopSpeaking();
      cleanupMic();
    };
  }, [cleanupMic, stopSpeaking]);

  return {
    playingId,
    loadingTtsId,
    ttsError,
    speak,
    stopSpeaking,
    isRecording,
    isTranscribing,
    audioLevel,
    micError,
    startRecording,
    stopRecording,
  };
}
