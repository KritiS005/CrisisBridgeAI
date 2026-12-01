export const STOP_SPEECH_EVENT = 'crisisbridge:stop-speech';

/**
 * Stops any active Web Speech synthesis playback across all warning cards
 * and notifies mounted AudioReadAloud components to reset their UI state.
 */
export function stopAllSpeechPlayback(sourceId = null) {
  if (typeof window !== 'undefined') {
    if ('speechSynthesis' in window) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // Ignore browser speechSynthesis cancel errors
      }
    }
    window.dispatchEvent(new CustomEvent(STOP_SPEECH_EVENT, { detail: { sourceId } }));
  }
}
