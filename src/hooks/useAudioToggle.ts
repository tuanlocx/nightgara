import { useCallback, useEffect } from 'react';
import { getAudioEngine } from '../game/audio';
import { useGameStore } from '../store/useGameStore';

/**
 * Keeps the Web Audio engine in sync with the persisted settings and unlocks
 * the AudioContext on the first user gesture.
 */
export function useAudioToggle() {
  const muted = useGameStore((state) => state.settings.muted);
  const volume = useGameStore((state) => state.settings.volume);
  const setMutedSetting = useGameStore((state) => state.setMuted);
  const setVolumeSetting = useGameStore((state) => state.setVolume);

  useEffect(() => {
    const audio = getAudioEngine();
    audio.setVolume(volume);
    audio.setMuted(muted);
  }, [muted, volume]);

  useEffect(() => {
    const audio = getAudioEngine();
    const unlock = () => {
      void audio.unlock();
    };
    const onPointerDown = () => unlock();
    const onKeyDown = () => unlock();
    window.addEventListener('pointerdown', onPointerDown, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  const toggleMuted = useCallback(() => {
    const audio = getAudioEngine();
    const next = !useGameStore.getState().settings.muted;
    void audio.unlock();
    audio.setMuted(next);
    setMutedSetting(next);
  }, [setMutedSetting]);

  const setVolume = useCallback(
    (value: number) => {
      const audio = getAudioEngine();
      audio.setVolume(value);
      setVolumeSetting(value);
    },
    [setVolumeSetting],
  );

  const unlock = useCallback(() => {
    void getAudioEngine().unlock();
  }, []);

  return { muted, volume, toggleMuted, setVolume, unlock };
}
