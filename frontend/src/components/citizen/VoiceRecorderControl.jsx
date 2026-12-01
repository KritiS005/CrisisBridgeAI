import React, { useState, useRef, useEffect, useCallback } from 'react';
import { Mic, Square, RotateCcw, Trash2, RefreshCw, AlertTriangle, CheckCircle2 } from 'lucide-react';
import { api } from '../../services/api';
import { stopAllSpeechPlayback } from '../../utils/audioCoordinator';

const MAX_RECORDING_SECONDS = 90;

function formatTime(sec) {
  const m = String(Math.floor(sec / 60)).padStart(2, '0');
  const s = String(sec % 60).padStart(2, '0');
  return `${m}:${s}`;
}

function getSupportedMimeType() {
  if (typeof MediaRecorder === 'undefined') return '';
  const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus', 'audio/ogg'];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // Ignore probe error
    }
  }
  return '';
}

/**
 * Reusable citizen voice recorder that records audio via MediaRecorder,
 * stops any warning read-aloud before recording, and transcribes via
 * POST /api/v1/assistance/transcribe without overwriting typed text.
 */
export function VoiceRecorderControl({
  onTranscript,
  isActive = true,
  buttonLabel = 'Speak (Voice Input)',
  compact = false,
  autoFocusButton = false,
}) {
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioUrl, setAudioUrl] = useState(null);
  const [transcribing, setTranscribing] = useState(false);
  const [micError, setMicError] = useState(null);
  const [statusNotice, setStatusNotice] = useState(null);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const mimeRef = useRef('audio/webm');
  const startBtnRef = useRef(null);

  const browserSupported =
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia) &&
    typeof MediaRecorder !== 'undefined';

  const cleanupMedia = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      try {
        mediaRecorderRef.current.stop();
      } catch {
        // Ignore stop errors during cleanup
      }
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => {
      cleanupMedia();
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    };
  }, [cleanupMedia, audioUrl]);

  useEffect(() => {
    if (!isActive) {
      cleanupMedia();
      setIsRecording(false);
    }
  }, [isActive, cleanupMedia]);

  useEffect(() => {
    if (autoFocusButton && startBtnRef.current) {
      startBtnRef.current.focus();
    }
  }, [autoFocusButton]);

  const transcribeBlob = useCallback(
    async (blob, mimeType) => {
      if (!blob || blob.size < 100) {
        setMicError('Recording was silent or too short. Please speak clearly or type your message below.');
        return;
      }
      setTranscribing(true);
      setMicError(null);
      setStatusNotice(null);
      try {
        const formData = new FormData();
        const ext = mimeType.includes('mp4')
          ? 'mp4'
          : mimeType.includes('ogg')
          ? 'ogg'
          : mimeType.includes('wav')
          ? 'wav'
          : 'webm';
        formData.append('file', blob, `emergency_recording.${ext}`);

        const result = await api.transcribeEmergencyAudio(formData);
        if (result?.success && result.transcript) {
          setStatusNotice('Voice transcribed. Review and edit the text below before submitting.');
          if (onTranscript) onTranscript(result.transcript, result);
        } else {
          setMicError(
            result?.error ||
              'Could not transcribe recording. You can retry or type your message directly.'
          );
        }
      } catch (err) {
        setMicError(
          err?.message ||
            'Voice transcription failed or network unavailable. Please type your message directly.'
        );
      } finally {
        setTranscribing(false);
      }
    },
    [onTranscript]
  );

  const stopRecording = useCallback(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (mediaRecorderRef.current && mediaRecorderRef.current.state === 'recording') {
      mediaRecorderRef.current.stop();
    }
    setIsRecording(false);
  }, []);

  const startRecording = async () => {
    if (!browserSupported) {
      setMicError('Voice recording is not supported in this browser. Please type your message directly.');
      return;
    }

    // Never record warning playback audio
    stopAllSpeechPlayback();

    setMicError(null);
    setStatusNotice(null);
    chunksRef.current = [];
    if (audioUrl) {
      URL.revokeObjectURL(audioUrl);
      setAudioUrl(null);
    }
    setAudioBlob(null);

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const chosenMime = getSupportedMimeType();
      mimeRef.current = chosenMime || 'audio/webm';
      const recorder = new MediaRecorder(stream, chosenMime ? { mimeType: chosenMime } : undefined);
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (event) => {
        if (event.data && event.data.size > 0) {
          chunksRef.current.push(event.data);
        }
      };

      recorder.onstop = async () => {
        const finalMime = recorder.mimeType || mimeRef.current || 'audio/webm';
        const blob = new Blob(chunksRef.current, { type: finalMime });
        setAudioBlob(blob);
        const url = URL.createObjectURL(blob);
        setAudioUrl(url);

        if (streamRef.current) {
          streamRef.current.getTracks().forEach((t) => t.stop());
          streamRef.current = null;
        }
        await transcribeBlob(blob, finalMime);
      };

      recorder.start(250);
      setIsRecording(true);
      setRecordingSeconds(0);
      timerRef.current = setInterval(() => {
        setRecordingSeconds((prev) => {
          const next = prev + 1;
          if (next >= MAX_RECORDING_SECONDS) {
            stopRecording();
          }
          return next;
        });
      }, 1000);
    } catch (err) {
      let msg = 'Could not access microphone. Please type your message directly.';
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        msg = 'Microphone permission was denied. Allow mic access in your browser address bar, or type your message below.';
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        msg = 'No microphone was found on this device. Please type your message below.';
      }
      setMicError(msg);
      setIsRecording(false);
    }
  };

  const discardRecording = () => {
    if (audioUrl) URL.revokeObjectURL(audioUrl);
    setAudioBlob(null);
    setAudioUrl(null);
    setRecordingSeconds(0);
    setMicError(null);
    setStatusNotice(null);
  };

  return (
    <div
      className="citizen-assistance-voice-box"
      style={{ padding: compact ? '0.85rem' : '1rem', textAlign: 'left' }}
    >
      <p style={{ margin: '0 0 0.65rem 0', fontSize: '0.78rem', color: 'var(--text-muted)', lineHeight: 1.45 }}>
        Speak in <strong>Hindi, English, or Hinglish</strong>. When you stop recording, audio is sent to CrisisBridge&apos;s backend (<strong>Google Gemini AI</strong>) for transcription. Raw audio is not saved.
      </p>

      {micError && (
        <div
          role="alert"
          className="citizen-assistance-error-banner"
          style={{ marginBottom: '0.75rem', display: 'flex', alignItems: 'flex-start', gap: '8px' }}
        >
          <AlertTriangle size={15} style={{ flexShrink: 0, marginTop: 2 }} aria-hidden="true" />
          <span>{micError}</span>
        </div>
      )}

      {statusNotice && !micError && (
        <div
          role="status"
          style={{
            marginBottom: '0.75rem',
            padding: '0.55rem 0.75rem',
            borderRadius: '6px',
            background: 'var(--status-stable-bg, #f0fdf4)',
            border: '1px solid var(--status-stable-border, #86efac)',
            color: 'var(--status-stable, #166534)',
            fontSize: '0.82rem',
            fontWeight: 600,
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
          }}
        >
          <CheckCircle2 size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
          <span>{statusNotice}</span>
        </div>
      )}

      {!isRecording && !audioBlob && (
        <button
          ref={startBtnRef}
          type="button"
          className="btn btn-primary cb-touch-target"
          onClick={startRecording}
          disabled={transcribing || !browserSupported}
          aria-label={buttonLabel}
          style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', minHeight: '44px' }}
        >
          <Mic size={18} aria-hidden="true" />
          <span>{buttonLabel}</span>
        </button>
      )}

      {isRecording && (
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.75rem' }}>
          <div className="citizen-assistance-recording-status" role="status" aria-live="polite">
            <div className="recording-dot" />
            <span>
              Recording ({formatTime(recordingSeconds)} / {formatTime(MAX_RECORDING_SECONDS)})
            </span>
          </div>
          <button
            type="button"
            className="btn cb-touch-target"
            onClick={stopRecording}
            aria-label="Stop Recording"
            style={{
              background: '#dc2626',
              color: '#ffffff',
              border: 'none',
              minHeight: '44px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontWeight: 700,
            }}
          >
            <Square size={14} aria-hidden="true" />
            <span>Stop Recording</span>
          </button>
        </div>
      )}

      {!isRecording && audioBlob && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
          {transcribing && (
            <div
              role="status"
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                color: 'var(--color-terracotta)',
                fontSize: '0.85rem',
                fontWeight: 600,
              }}
            >
              <RefreshCw size={14} className="spin" aria-hidden="true" />
              <span>Transcribing voice via Gemini AI...</span>
            </div>
          )}
          {audioUrl && (
            <audio controls src={audioUrl} style={{ width: '100%', maxWidth: '380px', height: '40px' }} />
          )}
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {micError && (
              <button
                type="button"
                className="btn btn-primary btn-sm cb-touch-target"
                onClick={() => transcribeBlob(audioBlob, mimeRef.current)}
                disabled={transcribing}
                style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              >
                <RefreshCw size={14} aria-hidden="true" />
                <span>Retry Transcription</span>
              </button>
            )}
            <button
              type="button"
              className="btn btn-outline btn-sm cb-touch-target"
              onClick={startRecording}
              disabled={transcribing}
              style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <RotateCcw size={14} aria-hidden="true" />
              <span>Record Again</span>
            </button>
            <button
              type="button"
              className="btn btn-outline btn-sm cb-touch-target"
              onClick={discardRecording}
              disabled={transcribing}
              style={{
                minHeight: '44px',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                color: '#dc2626',
                borderColor: '#fca5a5',
              }}
            >
              <Trash2 size={14} aria-hidden="true" />
              <span>Discard</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
