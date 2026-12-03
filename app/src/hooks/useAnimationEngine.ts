import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimationEngine } from '../engine/AnimationEngine';
import {
  DEFAULT_ANIMATION_CONFIG,
  type AnimationConfig,
  type EngineSnapshot,
} from '../types/animation';

const INITIAL_SNAPSHOT: EngineSnapshot = {
  playbackState: 'idle',
  stageLabel: 'Empty canvas',
  elapsedTime: 0,
  progress: 0,
  totalParticles: 0,
  waitingCount: 0,
  fallingCount: 0,
  settlingCount: 0,
  landedCount: 0,
};

export function useAnimationEngine() {
  const engineRef = useRef<AnimationEngine | null>(null);
  if (!engineRef.current) {
    engineRef.current = new AnimationEngine();
  }

  const [snapshot, setSnapshot] = useState<EngineSnapshot>(INITIAL_SNAPSHOT);
  const [config, setConfig] = useState<AnimationConfig>({
    ...DEFAULT_ANIMATION_CONFIG,
    effects: { ...DEFAULT_ANIMATION_CONFIG.effects },
  });
  const [drawnCount, setDrawnCount] = useState<number>(0);

  useEffect(() => {
    const engine = engineRef.current;
    if (!engine) return;

    engine.setListeners(
      (nextSnapshot) => setSnapshot(nextSnapshot),
      (count) => setDrawnCount(count)
    );

    return () => {
      engine.setListeners(null, null);
      engine.dispose();
    };
  }, []);

  const updateConfig = useCallback((partial: Partial<AnimationConfig>) => {
    setConfig((prev) => ({
      ...prev,
      ...partial,
      effects: partial.effects
        ? { ...prev.effects, ...partial.effects }
        : prev.effects,
    }));
    engineRef.current?.updateConfig(partial);
  }, []);

  const resetDefaults = useCallback(() => {
    const next: AnimationConfig = {
      ...DEFAULT_ANIMATION_CONFIG,
      effects: { ...DEFAULT_ANIMATION_CONFIG.effects },
    };
    setConfig(next);
    engineRef.current?.updateConfig(next);
  }, []);

  const play = useCallback(() => engineRef.current?.play(), []);
  const pause = useCallback(() => engineRef.current?.pause(), []);
  const resume = useCallback(() => engineRef.current?.resume(), []);
  const restart = useCallback(() => engineRef.current?.restart(), []);
  const reverse = useCallback(() => engineRef.current?.reverse(), []);
  const reset = useCallback(() => engineRef.current?.reset(), []);

  return {
    engine: engineRef.current,
    snapshot,
    config,
    drawnCount,
    play,
    pause,
    resume,
    restart,
    reverse,
    reset,
    updateConfig,
    resetDefaults,
  };
}
