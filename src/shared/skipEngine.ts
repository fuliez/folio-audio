import type { AppSettings, Book, BookWithChapters, Chapter } from './types';

export type SkipRuleSource = 'book' | 'global' | 'auto-detected' | 'none';

export interface SkipRule {
  introSkipSec: number;
  outroSkipSec: number;
  source: SkipRuleSource;
}

/**
 * Reserved extension point for future automatic intro/outro detection
 * (e.g. acoustic fingerprinting or ASR transcript boundary matching).
 */
export interface ChapterSkipOverride {
  chapterId: string;
  introSkipSec: number;
  outroSkipSec: number;
  confidence?: number;
  provider: string;
}

export interface SkipDetectorProvider {
  readonly id: string;
  readonly name: string;
  detectForBook(book: BookWithChapters): Promise<ChapterSkipOverride[]>;
}

export interface EffectiveChapterBounds {
  rawDurationSec: number;
  requestedIntroSkipSec: number;
  requestedOutroSkipSec: number;
  effectiveIntroSkipSec: number;
  effectiveOutroSkipSec: number;
  playableStartSec: number;
  playableEndSec: number;
  effectiveDurationSec: number;
  bypassed: boolean;
  bypassReason: 'chapter_too_short' | 'invalid_duration' | null;
}

function sanitizeSkipSeconds(value: number): number {
  if (!Number.isFinite(value) || value <= 0) {
    return 0;
  }
  return Math.round(value * 10) / 10;
}

/**
 * Resolves the active intro/outro skip rule for a book (with optional future
 * per-chapter auto-detection override).
 */
export function resolveBookSkipRule(
  book: Pick<Book, 'useGlobalSkip' | 'introSkipSec' | 'outroSkipSec'>,
  settings: Pick<AppSettings, 'globalIntroSkipSec' | 'globalOutroSkipSec'>,
  override?: ChapterSkipOverride | null
): SkipRule {
  if (override) {
    const introSkipSec = sanitizeSkipSeconds(override.introSkipSec);
    const outroSkipSec = sanitizeSkipSeconds(override.outroSkipSec);
    return {
      introSkipSec,
      outroSkipSec,
      source: introSkipSec > 0 || outroSkipSec > 0 ? 'auto-detected' : 'none'
    };
  }

  if (book.useGlobalSkip) {
    const introSkipSec = sanitizeSkipSeconds(settings.globalIntroSkipSec);
    const outroSkipSec = sanitizeSkipSeconds(settings.globalOutroSkipSec);
    return {
      introSkipSec,
      outroSkipSec,
      source: introSkipSec > 0 || outroSkipSec > 0 ? 'global' : 'none'
    };
  }

  const introSkipSec = sanitizeSkipSeconds(book.introSkipSec);
  const outroSkipSec = sanitizeSkipSeconds(book.outroSkipSec);
  return {
    introSkipSec,
    outroSkipSec,
    source: introSkipSec > 0 || outroSkipSec > 0 ? 'book' : 'none'
  };
}

/**
 * Computes effective playable bounds for a chapter, enforcing boundary protection:
 * if introSkip + outroSkip >= chapter duration, both skips are bypassed so the chapter
 * plays completely instead of being skipped or triggering an infinite loop.
 */
export function computeEffectiveChapterBounds(
  chapterDurationSec: number,
  rule: Pick<SkipRule, 'introSkipSec' | 'outroSkipSec'>
): EffectiveChapterBounds {
  const requestedIntro = sanitizeSkipSeconds(rule.introSkipSec);
  const requestedOutro = sanitizeSkipSeconds(rule.outroSkipSec);

  if (!Number.isFinite(chapterDurationSec) || chapterDurationSec <= 0) {
    return {
      rawDurationSec: 0,
      requestedIntroSkipSec: requestedIntro,
      requestedOutroSkipSec: requestedOutro,
      effectiveIntroSkipSec: 0,
      effectiveOutroSkipSec: 0,
      playableStartSec: 0,
      playableEndSec: 0,
      effectiveDurationSec: 0,
      bypassed: requestedIntro > 0 || requestedOutro > 0,
      bypassReason: 'invalid_duration'
    };
  }

  if (requestedIntro + requestedOutro >= chapterDurationSec) {
    return {
      rawDurationSec: chapterDurationSec,
      requestedIntroSkipSec: requestedIntro,
      requestedOutroSkipSec: requestedOutro,
      effectiveIntroSkipSec: 0,
      effectiveOutroSkipSec: 0,
      playableStartSec: 0,
      playableEndSec: chapterDurationSec,
      effectiveDurationSec: chapterDurationSec,
      bypassed: true,
      bypassReason: 'chapter_too_short'
    };
  }

  const playableStartSec = requestedIntro;
  const playableEndSec = chapterDurationSec - requestedOutro;

  return {
    rawDurationSec: chapterDurationSec,
    requestedIntroSkipSec: requestedIntro,
    requestedOutroSkipSec: requestedOutro,
    effectiveIntroSkipSec: requestedIntro,
    effectiveOutroSkipSec: requestedOutro,
    playableStartSec,
    playableEndSec,
    effectiveDurationSec: playableEndSec - playableStartSec,
    bypassed: false,
    bypassReason: null
  };
}

/**
 * Determines whether normal playback has reached the outro skip threshold and
 * should seamlessly advance to the next chapter.
 */
export function shouldTriggerOutroSkip(
  chapterLocalTimeSec: number,
  bounds: EffectiveChapterBounds,
  options?: { userManuallyEnteredOutro?: boolean; epsilonSec?: number }
): boolean {
  if (bounds.bypassed || bounds.effectiveOutroSkipSec <= 0 || bounds.rawDurationSec <= 0) {
    return false;
  }
  if (options?.userManuallyEnteredOutro) {
    return false;
  }
  const epsilon = options?.epsilonSec ?? 0.08;
  return chapterLocalTimeSec >= bounds.playableEndSec - epsilon;
}

export function findNextPlayableChapter(
  chapters: Chapter[],
  currentChapterIndex: number
): Chapter | null {
  for (let i = currentChapterIndex + 1; i < chapters.length; i++) {
    if (!chapters[i].isSkipped) {
      return chapters[i];
    }
  }
  return null;
}

export function findPrevPlayableChapter(
  chapters: Chapter[],
  currentChapterIndex: number
): Chapter | null {
  for (let i = currentChapterIndex - 1; i >= 0; i--) {
    if (!chapters[i].isSkipped) {
      return chapters[i];
    }
  }
  return null;
}

export function findInitialPlayableChapter(
  chapters: Chapter[],
  mainStartChapterIndex = 0
): Chapter | null {
  if (chapters.length === 0) return null;

  const startIdx = Math.max(0, Math.min(mainStartChapterIndex, chapters.length - 1));
  for (let i = startIdx; i < chapters.length; i++) {
    if (!chapters[i].isSkipped) {
      return chapters[i];
    }
  }
  // Fallback: first non-skipped chapter anywhere, else first chapter
  return chapters.find((ch) => !ch.isSkipped) ?? chapters[0];
}
