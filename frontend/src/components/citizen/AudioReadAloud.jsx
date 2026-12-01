import React, { useState, useEffect, useRef, useCallback, useId } from 'react';
import { Volume2, Play, Pause, Square, AlertTriangle } from 'lucide-react';
import { STOP_SPEECH_EVENT, stopAllSpeechPlayback } from '../../utils/audioCoordinator';

const MAX_CHUNK_CHARS = 180;

/**
 * Splits cleaned speech text into ordered sentence/clause chunks <= MAX_CHUNK_CHARS
 * so long warnings play reliably to the end without skipping or repeating parts.
 */
export function splitSpeechChunks(cleanText, maxLen = MAX_CHUNK_CHARS) {
  if (!cleanText) return [];
  const sentences = cleanText
    .split(/(?<=[.!?।])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks = [];
  for (const sentence of sentences) {
    if (sentence.length <= maxLen) {
      chunks.push(sentence);
      continue;
    }
    // Split oversized sentences on commas/spaces without dropping words
    const words = sentence.split(/\s+/);
    let current = '';
    for (const w of words) {
      if (!current) {
        current = w;
      } else if (current.length + 1 + w.length <= maxLen) {
        current += ` ${w}`;
      } else {
        chunks.push(current);
        current = w;
      }
    }
    if (current) chunks.push(current);
  }
  return chunks;
}

/**
 * Selects a matching voice for targetLang ('hi-IN' or 'en-IN').
 * Prefers localService === true; returns { voice, isOnline, hasAnyVoice }.
 */
export function selectMatchingVoice(voices, language, allowOnline = false) {
  const prefix = language === 'hi' ? 'hi' : 'en';
  const targetLocale = language === 'hi' ? 'hi-IN' : 'en-IN';
  const matching = (voices || []).filter((v) =>
    (v.lang || '').toLowerCase().startsWith(prefix)
  );

  if (matching.length === 0) {
    return { voice: null, isOnline: false, onlineCandidate: null, hasAnyVoice: false };
  }

  const localExact = matching.find((v) => v.localService && v.lang === targetLocale);
  const localAny = localExact || matching.find((v) => v.localService);
  if (localAny) {
    return { voice: localAny, isOnline: false, onlineCandidate: null, hasAnyVoice: true };
  }

  const onlineExact = matching.find((v) => v.lang === targetLocale) || matching[0];
  if (allowOnline && onlineExact) {
    return { voice: onlineExact, isOnline: true, onlineCandidate: onlineExact, hasAnyVoice: true };
  }
  return { voice: null, isOnline: true, onlineCandidate: onlineExact, hasAnyVoice: true };
}

function cleanTextForSpeech(raw) {
  return (raw || '')
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, ' ')
    .replace(/🚨|⚠️|🆘/g, ' ')
    .replace(/[•\-*#_`]/g, ' ')
    .replace(/\r?\n/g, '. ')
    .replace(/\s{2,}/g, ' ')
    .trim();
}

/**
 * AudioReadAloud — plays the complete approved warning text using the browser's
 * Web Speech API with ordered chunking, Listen / Pause / Resume / Stop controls,
 * local-voice preference, single-active-warning coordination, and clear error states.
 */
export function AudioReadAloud({ text, language = 'en' }) {
  const instanceId = useId();
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [isPaused, setIsPaused] = useState(false);
  const [supported, setSupported] = useState(false);
  const [voices, setVoices] = useState([]);
  const [allowOnlineVoice, setAllowOnlineVoice] = useState(false);
  const [playbackError, setPlaybackError] = useState(null);

  const sessionRef = useRef(0);
  const chunksRef = useRef([]);
  const chunkIndexRef = useRef(0);
  const resumeIntervalRef = useRef(null);
  const activeVoiceRef = useRef(null);

  const clearResumeTimer = useCallback(() => {
    if (resumeIntervalRef.current) {
      clearInterval(resumeIntervalRef.current);
      resumeIntervalRef.current = null;
    }
  }, []);

  const resetLocalState = useCallback(() => {
    sessionRef.current += 1;
    clearResumeTimer();
    chunksRef.current = [];
    chunkIndexRef.current = 0;
    setIsSpeaking(false);
    setIsPaused(false);
  }, [clearResumeTimer]);

  // Support detection, async voice loading, global stop listener, and unmount cleanup
  useEffect(() => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      return undefined;
    }
    setSupported(true);

    const loadVoices = () => {
      const list = window.speechSynthesis.getVoices() || [];
      setVoices(list);
    };
    loadVoices();
    window.speechSynthesis.addEventListener('voiceschanged', loadVoices);

    const onGlobalStop = (e) => {
      if (e?.detail?.sourceId !== instanceId) {
        resetLocalState();
      }
    };
    window.addEventListener(STOP_SPEECH_EVENT, onGlobalStop);

    return () => {
      window.speechSynthesis.removeEventListener('voiceschanged', loadVoices);
      window.removeEventListener(STOP_SPEECH_EVENT, onGlobalStop);
      resetLocalState();
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore cancel errors on unmount
      }
    };
  }, [instanceId, resetLocalState]);

  // Stop audio immediately when language or warning text changes
  useEffect(() => {
    setPlaybackError(null);
    setAllowOnlineVoice(false);
    if (isSpeaking || isPaused) {
      stopAllSpeechPlayback();
      resetLocalState();
    }
  }, [language, text]); // eslint-disable-line react-hooks/exhaustive-deps

  const speakChunk = useCallback(
    (index, mySession, voice) => {
      if (mySession !== sessionRef.current) return;
      const chunks = chunksRef.current;
      if (index >= chunks.length) {
        resetLocalState();
        return;
      }

      chunkIndexRef.current = index;
      const targetLang = language === 'hi' ? 'hi-IN' : 'en-IN';
      const utterance = new SpeechSynthesisUtterance(chunks[index]);
      utterance.lang = targetLang;
      utterance.rate = language === 'hi' ? 0.9 : 0.95;
      utterance.pitch = 1.0;
      utterance.volume = 1.0;
      if (voice) utterance.voice = voice;

      utterance.onend = () => {
        if (mySession !== sessionRef.current) return;
        speakChunk(index + 1, mySession, voice);
      };

      utterance.onerror = (e) => {
        if (mySession !== sessionRef.current) return;
        if (e?.error !== 'interrupted' && e?.error !== 'canceled') {
          setPlaybackError(
            `Audio playback failed (${e?.error || 'unknown error'}). Please read the warning text below.`
          );
        }
        resetLocalState();
      };

      try {
        window.speechSynthesis.speak(utterance);
      } catch (err) {
        setPlaybackError(
          `Audio playback could not start (${err?.message || 'error'}). Please read the warning text below.`
        );
        resetLocalState();
      }
    },
    [language, resetLocalState]
  );

  const handleListen = (overrideOnline = allowOnlineVoice) => {
    if (!supported || !text) return;
    setPlaybackError(null);

    const currentVoices = window.speechSynthesis.getVoices() || voices;
    const { voice, onlineCandidate, hasAnyVoice } = selectMatchingVoice(
      currentVoices,
      language,
      overrideOnline
    );

    if (!voice) {
      const langLabel = language === 'hi' ? 'Hindi (hi-IN)' : 'English';
      if (hasAnyVoice && onlineCandidate) {
        setPlaybackError({
          type: 'online-prompt',
          message: `No local ${langLabel} voice is installed on this device. An online browser voice (${onlineCandidate.name}) is available.`,
        });
      } else {
        setPlaybackError({
          type: 'missing',
          message: `No suitable ${langLabel} voice is available on this device/browser. Please read the warning text below.`,
        });
      }
      return;
    }

    // Stop any other warning playback first
    stopAllSpeechPlayback(instanceId);
    resetLocalState();

    const clean = cleanTextForSpeech(text);
    const chunks = splitSpeechChunks(clean);
    if (chunks.length === 0) return;

    const mySession = sessionRef.current + 1;
    sessionRef.current = mySession;
    chunksRef.current = chunks;
    chunkIndexRef.current = 0;
    activeVoiceRef.current = voice;

    setIsSpeaking(true);
    setIsPaused(false);
    speakChunk(0, mySession, voice);

    clearResumeTimer();
    resumeIntervalRef.current = setInterval(() => {
      if (mySession !== sessionRef.current) return;
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused && !isPaused) {
        // Keep long utterances alive in Chromium without altering user-initiated pause
        window.speechSynthesis.pause();
        window.speechSynthesis.resume();
      }
    }, 10000);
  };

  const handlePause = () => {
    if (!supported || !isSpeaking || isPaused) return;
    try {
      window.speechSynthesis.pause();
      setIsPaused(true);
    } catch {
      setPlaybackError({ type: 'error', message: 'Could not pause playback in this browser.' });
    }
  };

  const handleResume = () => {
    if (!supported || !isSpeaking || !isPaused) return;
    try {
      window.speechSynthesis.resume();
      setIsPaused(false);
    } catch {
      setPlaybackError({ type: 'error', message: 'Could not resume playback in this browser.' });
    }
  };

  const handleStop = () => {
    stopAllSpeechPlayback();
    resetLocalState();
  };

  if (!supported) {
    return (
      <div className="audio-speech-bar" style={{ opacity: 0.75 }}>
        <Volume2 size={18} color="var(--text-muted)" aria-hidden="true" />
        <span style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
          Audio read-aloud is not supported in this browser. Please read the warning text below.
        </span>
      </div>
    );
  }

  const barLabel = language === 'hi' ? 'चेतावनी सुनें' : 'Listen to Warning';
  const listenBtnLabel = language === 'hi' ? 'सुनें (Listen)' : 'Listen';
  const pauseBtnLabel = language === 'hi' ? 'रोककर रखें (Pause)' : 'Pause';
  const resumeBtnLabel = language === 'hi' ? 'फिर चलाएं (Resume)' : 'Resume';
  const stopBtnLabel = language === 'hi' ? 'बंद करें (Stop)' : 'Stop';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.5rem', marginBottom: '0.75rem' }}>
      <div className="audio-speech-bar" style={{ flexWrap: 'wrap', gap: '0.5rem' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Volume2 size={18} color="var(--color-terracotta)" aria-hidden="true" />
          <span style={{ fontSize: '0.88rem', fontWeight: 700, color: '#ffffff' }}>
            {barLabel}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
          {!isSpeaking && (
            <button
              type="button"
              className="btn btn-sm btn-outline cb-touch-target"
              onClick={() => handleListen(allowOnlineVoice)}
              disabled={!text}
              aria-label={listenBtnLabel}
              style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Play size={14} aria-hidden="true" />
              <span>{listenBtnLabel}</span>
            </button>
          )}

          {isSpeaking && !isPaused && (
            <button
              type="button"
              className="btn btn-sm btn-outline cb-touch-target"
              onClick={handlePause}
              aria-label={pauseBtnLabel}
              style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Pause size={14} aria-hidden="true" />
              <span>{pauseBtnLabel}</span>
            </button>
          )}

          {isSpeaking && isPaused && (
            <button
              type="button"
              className="btn btn-sm btn-primary cb-touch-target"
              onClick={handleResume}
              aria-label={resumeBtnLabel}
              style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Play size={14} aria-hidden="true" />
              <span>{resumeBtnLabel}</span>
            </button>
          )}

          {isSpeaking && (
            <button
              type="button"
              className="btn btn-sm btn-danger cb-touch-target"
              onClick={handleStop}
              aria-label={stopBtnLabel}
              style={{ minHeight: '44px', display: 'inline-flex', alignItems: 'center', gap: '5px' }}
            >
              <Square size={14} aria-hidden="true" />
              <span>{stopBtnLabel}</span>
            </button>
          )}
        </div>
      </div>

      {playbackError && (
        <div
          role="alert"
          style={{
            padding: '0.6rem 0.8rem',
            borderRadius: '8px',
            background: '#fffbeb',
            border: '1px solid #fde68a',
            color: '#92400e',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '0.5rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertTriangle size={15} style={{ flexShrink: 0 }} aria-hidden="true" />
            <span>{typeof playbackError === 'string' ? playbackError : playbackError.message}</span>
          </div>
          {typeof playbackError === 'object' && playbackError.type === 'online-prompt' && (
            <button
              type="button"
              className="btn btn-sm btn-outline cb-touch-target"
              onClick={() => {
                setAllowOnlineVoice(true);
                handleListen(true);
              }}
              style={{ minHeight: '38px', background: '#ffffff' }}
            >
              Allow Online Voice
            </button>
          )}
        </div>
      )}
    </div>
  );
}
