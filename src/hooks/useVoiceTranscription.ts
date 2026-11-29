import { useCallback, useEffect, useRef, useState } from 'react';

interface UseVoiceTranscriptionResult {
  isRecording: boolean;
  isTranscribing: boolean;
  recordingSeconds: number;
  voiceError: string | null;
  startRecording: () => Promise<void>;
  stopRecording: () => void;
  clearVoiceError: () => void;
}

export function useVoiceTranscription(
  onTranscribed: (text: string) => void
): UseVoiceTranscriptionResult {
  const [isRecording, setIsRecording] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const timerRef = useRef<number | null>(null);
  const onTranscribedRef = useRef(onTranscribed);
  onTranscribedRef.current = onTranscribed;

  const cleanupStream = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupStream();
    };
  }, [cleanupStream]);

  const stopRecording = useCallback(() => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
    cleanupStream();
  }, [cleanupStream]);

  const startRecording = useCallback(async () => {
    setVoiceError(null);
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setVoiceError('Microphone recording is not supported in this browser.');
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      chunksRef.current = [];

      const preferredTypes = [
        'audio/webm;codecs=opus',
        'audio/webm',
        'audio/ogg;codecs=opus',
        'audio/mp4',
      ];
      const supportedMime =
        preferredTypes.find((type) => MediaRecorder.isTypeSupported(type)) || '';

      const recorder = supportedMime
        ? new MediaRecorder(stream, { mimeType: supportedMime })
        : new MediaRecorder(stream);

      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event: BlobEvent) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || supportedMime || 'audio/webm';
        const audioBlob = new Blob(chunksRef.current, { type: finalMime });
        chunksRef.current = [];

        if (audioBlob.size === 0) {
          setVoiceError('No audio captured.');
          return;
        }

        setIsTranscribing(true);
        try {
          const base64 = await new Promise<string>((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => {
              const raw = String(reader.result || '');
              resolve(raw.includes(',') ? raw.split(',')[1] : raw);
            };
            reader.onerror = () => reject(new Error('Failed to read recorded audio.'));
            reader.readAsDataURL(audioBlob);
          });

          const res = await fetch('/api/transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64,
              mimeType: finalMime.split(';')[0],
            }),
          });

          const data = await res.json();
          if (!res.ok) {
            throw new Error(data.error || 'Audio transcription failed.');
          }

          if (data.text) {
            onTranscribedRef.current(data.text);
          }
        } catch (err: any) {
          setVoiceError(err?.message || 'Unable to transcribe audio.');
        } finally {
          setIsTranscribing(false);
        }
      };

      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start();
      timerRef.current = window.setInterval(() => {
        setRecordingSeconds((s) => s + 1);
      }, 1000);
    } catch (err: any) {
      cleanupStream();
      setIsRecording(false);
      setVoiceError(err?.message || 'Microphone access denied.');
    }
  }, [cleanupStream]);

  return {
    isRecording,
    isTranscribing,
    recordingSeconds,
    voiceError,
    startRecording,
    stopRecording,
    clearVoiceError: () => setVoiceError(null),
  };
}
