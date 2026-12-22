import { useCallback, useEffect, useRef, useState } from 'react';

const BLUR_DEBOUNCE_MS = 1200;

export interface UseQuestionTimerOptions {
  questionId: string;
  initialDurationSec?: number;
  initialBlurCount?: number;
  enabled?: boolean;
  onTick?: (durationSec: number, tabBlurCount: number) => void;
}

export interface QuestionTimerSnapshot {
  duration_sec: number;
  tab_blur_count: number;
}

export interface UseQuestionTimerResult {
  durationSec: number;
  tabBlurCount: number;
  getSnapshot: () => QuestionTimerSnapshot;
}

/**
 * Geri sayımsız, sessiz kronometre ve sekme odaklanma (blur/visibility) takip hook'u.
 * `visibilitychange` (hidden) ve `window.blur` olaylarını 1200ms debounce ile tekil sayar.
 */
export function useQuestionTimer({
  questionId,
  initialDurationSec = 0,
  initialBlurCount = 0,
  enabled = true,
  onTick,
}: UseQuestionTimerOptions): UseQuestionTimerResult {
  const safeInitialSec = Number.isFinite(initialDurationSec)
    ? Math.max(0, Math.floor(initialDurationSec))
    : 0;
  const safeInitialBlur = Number.isFinite(initialBlurCount)
    ? Math.max(0, Math.floor(initialBlurCount))
    : 0;

  const [durationSec, setDurationSec] = useState<number>(safeInitialSec);
  const [tabBlurCount, setTabBlurCount] = useState<number>(safeInitialBlur);

  const accumulatedMsRef = useRef<number>(safeInitialSec * 1000);
  const lastTickMsRef = useRef<number>(Date.now());
  const blurCountRef = useRef<number>(safeInitialBlur);
  const lastBlurEventMsRef = useRef<number>(0);

  const onTickRef = useRef(onTick);
  onTickRef.current = onTick;

  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;

  const initialDurationRef = useRef(safeInitialSec);
  initialDurationRef.current = safeInitialSec;

  const initialBlurRef = useRef(safeInitialBlur);
  initialBlurRef.current = safeInitialBlur;

  // Her soru değişiminde kronometreyi temiz sıfırla/senkronize et.
  useEffect(() => {
    const startSec = initialDurationRef.current;
    const startBlur = initialBlurRef.current;

    accumulatedMsRef.current = startSec * 1000;
    lastTickMsRef.current = Date.now();
    blurCountRef.current = startBlur;
    lastBlurEventMsRef.current = 0;

    setDurationSec(startSec);
    setTabBlurCount(startBlur);
  }, [questionId]);

  // Saniyelik sessiz süre biriktirme
  useEffect(() => {
    if (!enabled) {
      return;
    }

    lastTickMsRef.current = Date.now();

    const intervalId = window.setInterval(() => {
      const now = Date.now();
      const delta = Math.max(0, now - lastTickMsRef.current);
      lastTickMsRef.current = now;
      accumulatedMsRef.current += delta;

      const nextSec = Math.floor(accumulatedMsRef.current / 1000);
      setDurationSec(nextSec);
      onTickRef.current?.(nextSec, blurCountRef.current);
    }, 1000);

    return () => {
      const now = Date.now();
      accumulatedMsRef.current += Math.max(0, now - lastTickMsRef.current);
      lastTickMsRef.current = now;
      window.clearInterval(intervalId);
    };
  }, [questionId, enabled]);

  // Sekme dışına çıkma / odak kaybı takibi (1200ms tekilleştirme)
  useEffect(() => {
    if (!enabled) {
      return;
    }

    const recordBlur = () => {
      if (!enabledRef.current) {
        return;
      }
      const now = Date.now();
      if (now - lastBlurEventMsRef.current < BLUR_DEBOUNCE_MS) {
        return;
      }
      lastBlurEventMsRef.current = now;
      blurCountRef.current += 1;
      setTabBlurCount(blurCountRef.current);
      onTickRef.current?.(Math.floor(accumulatedMsRef.current / 1000), blurCountRef.current);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        recordBlur();
      }
    };

    const handleWindowBlur = () => {
      recordBlur();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('blur', handleWindowBlur);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('blur', handleWindowBlur);
    };
  }, [questionId, enabled]);

  const getSnapshot = useCallback((): QuestionTimerSnapshot => {
    const extraMs = enabledRef.current ? Math.max(0, Date.now() - lastTickMsRef.current) : 0;
    return {
      duration_sec: Math.floor((accumulatedMsRef.current + extraMs) / 1000),
      tab_blur_count: blurCountRef.current,
    };
  }, []);

  return {
    durationSec,
    tabBlurCount,
    getSnapshot,
  };
}
