import { computeEffectiveChapterBounds, resolveBookSkipRule } from './skipEngine';
import type { AppSettings, Book, Chapter } from './types';

export interface BookProgressStats {
  activeChapterCount: number;
  totalChapterCount: number;
  totalEffectiveAudioSec: number;
  listenedEffectiveAudioSec: number;
  remainingEffectiveAudioSec: number;
  remainingRealSec: number;
  progressPercent: number;
}

export function clampPlaybackRate(rate: number): number {
  if (!Number.isFinite(rate)) return 1.0;
  const clamped = Math.min(3.0, Math.max(0.5, rate));
  return Math.round(clamped * 10) / 10;
}

/**
 * Calculates overall book completion percentage and real remaining listening
 * duration adjusted for active chapters, effective intro/outro skips, and playback rate.
 */
export function calculateBookProgress(
  book: Pick<
    Book,
    | 'currentChapterId'
    | 'currentPositionSec'
    | 'playbackRate'
    | 'useGlobalSkip'
    | 'introSkipSec'
    | 'outroSkipSec'
  >,
  chapters: Chapter[],
  settings: Pick<AppSettings, 'globalIntroSkipSec' | 'globalOutroSkipSec'>,
  overrides?: {
    currentChapterId?: string | null;
    currentPositionSec?: number;
    playbackRate?: number;
  }
): BookProgressStats {
  const rule = resolveBookSkipRule(book, settings);
  const activeChapterId =
    overrides?.currentChapterId !== undefined ? overrides.currentChapterId : book.currentChapterId;
  const currentPos =
    overrides?.currentPositionSec !== undefined
      ? overrides.currentPositionSec
      : book.currentPositionSec;
  const rate = clampPlaybackRate(overrides?.playbackRate ?? book.playbackRate ?? 1.0);

  const activeChapters = chapters.filter((ch) => !ch.isSkipped);
  if (activeChapters.length === 0) {
    return {
      activeChapterCount: 0,
      totalChapterCount: chapters.length,
      totalEffectiveAudioSec: 0,
      listenedEffectiveAudioSec: 0,
      remainingEffectiveAudioSec: 0,
      remainingRealSec: 0,
      progressPercent: 0
    };
  }

  let totalEffectiveAudioSec = 0;
  let listenedEffectiveAudioSec = 0;

  const currentFullIdx = activeChapterId
    ? chapters.findIndex((ch) => ch.id === activeChapterId)
    : -1;

  for (const ch of activeChapters) {
    const bounds = computeEffectiveChapterBounds(ch.durationSec, rule);
    totalEffectiveAudioSec += bounds.effectiveDurationSec;

    if (currentFullIdx === -1) {
      continue;
    }

    const chFullIdx = chapters.findIndex((item) => item.id === ch.id);
    if (chFullIdx < currentFullIdx) {
      listenedEffectiveAudioSec += bounds.effectiveDurationSec;
    } else if (chFullIdx === currentFullIdx) {
      const clampedInChapter = Math.min(
        bounds.playableEndSec,
        Math.max(bounds.playableStartSec, currentPos)
      );
      listenedEffectiveAudioSec += Math.max(0, clampedInChapter - bounds.playableStartSec);
    }
  }

  const remainingEffectiveAudioSec = Math.max(0, totalEffectiveAudioSec - listenedEffectiveAudioSec);
  const remainingRealSec = remainingEffectiveAudioSec / rate;
  const progressPercent =
    totalEffectiveAudioSec > 0
      ? Math.min(100, Math.max(0, (listenedEffectiveAudioSec / totalEffectiveAudioSec) * 100))
      : 0;

  return {
    activeChapterCount: activeChapters.length,
    totalChapterCount: chapters.length,
    totalEffectiveAudioSec,
    listenedEffectiveAudioSec,
    remainingEffectiveAudioSec,
    remainingRealSec,
    progressPercent
  };
}

export function formatTime(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds < 0) return '00:00';
  const totalSec = Math.floor(seconds);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;

  const pad = (n: number) => n.toString().padStart(2, '0');
  if (hrs > 0) {
    return `${hrs}:${pad(mins)}:${pad(secs)}`;
  }
  return `${pad(mins)}:${pad(secs)}`;
}

export function formatDurationHuman(seconds: number): string {
  if (!Number.isFinite(seconds) || seconds <= 0) return '已听完';
  const totalSec = Math.round(seconds);
  if (totalSec < 60) {
    return `${totalSec}秒`;
  }
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);

  if (hrs > 0 && mins > 0) {
    return `${hrs}小时 ${mins}分钟`;
  }
  if (hrs > 0) {
    return `${hrs}小时`;
  }
  return `${mins}分钟`;
}
