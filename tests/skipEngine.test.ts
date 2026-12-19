import { describe, expect, it } from 'vitest';
import {
  computeEffectiveChapterBounds,
  findInitialPlayableChapter,
  findNextPlayableChapter,
  resolveBookSkipRule,
  shouldTriggerOutroSkip
} from '@shared/skipEngine';
import type { Chapter } from '@shared/types';

function makeChapter(index: number, isSkipped = false, durationSec = 300): Chapter {
  return {
    id: `ch-${index}`,
    bookId: 'book-1',
    chapterIndex: index,
    title: `第${index + 1}章`,
    filePath: `/audio/${index}.mp3`,
    startOffsetSec: 0,
    durationSec,
    isSkipped
  };
}

describe('skipEngine', () => {
  it('resolves global vs book-specific skip rules', () => {
    const settings = { globalIntroSkipSec: 12, globalOutroSkipSec: 18 };
    const bookUsingGlobal = { useGlobalSkip: true, introSkipSec: 5, outroSkipSec: 5 };
    const bookCustom = { useGlobalSkip: false, introSkipSec: 15, outroSkipSec: 20 };

    expect(resolveBookSkipRule(bookUsingGlobal, settings)).toEqual({
      introSkipSec: 12,
      outroSkipSec: 18,
      source: 'global'
    });

    expect(resolveBookSkipRule(bookCustom, settings)).toEqual({
      introSkipSec: 15,
      outroSkipSec: 20,
      source: 'book'
    });
  });

  it('computes normal playable bounds when chapter is long enough', () => {
    const bounds = computeEffectiveChapterBounds(300, { introSkipSec: 15, outroSkipSec: 20 });
    expect(bounds.bypassed).toBe(false);
    expect(bounds.playableStartSec).toBe(15);
    expect(bounds.playableEndSec).toBe(280);
    expect(bounds.effectiveDurationSec).toBe(265);
  });

  it('applies boundary protection when chapter duration <= intro + outro skip', () => {
    const exactBoundary = computeEffectiveChapterBounds(35, { introSkipSec: 15, outroSkipSec: 20 });
    expect(exactBoundary.bypassed).toBe(true);
    expect(exactBoundary.bypassReason).toBe('chapter_too_short');
    expect(exactBoundary.effectiveIntroSkipSec).toBe(0);
    expect(exactBoundary.effectiveOutroSkipSec).toBe(0);
    expect(exactBoundary.playableStartSec).toBe(0);
    expect(exactBoundary.playableEndSec).toBe(35);

    const shorter = computeEffectiveChapterBounds(20, { introSkipSec: 15, outroSkipSec: 20 });
    expect(shorter.bypassed).toBe(true);
    expect(shorter.effectiveDurationSec).toBe(20);
  });

  it('triggers outro skip only on normal playback and respects manual scrubbing into outro', () => {
    const bounds = computeEffectiveChapterBounds(120, { introSkipSec: 10, outroSkipSec: 20 });
    expect(shouldTriggerOutroSkip(99.5, bounds)).toBe(false);
    expect(shouldTriggerOutroSkip(100, bounds)).toBe(true);
    expect(shouldTriggerOutroSkip(105, bounds, { userManuallyEnteredOutro: true })).toBe(false);
  });

  it('skips marked pre-content / hidden chapters when finding initial or next playable chapter', () => {
    const chapters = [
      makeChapter(0, true),
      makeChapter(1, true),
      makeChapter(2, false),
      makeChapter(3, true),
      makeChapter(4, false)
    ];

    expect(findInitialPlayableChapter(chapters, 2)?.id).toBe('ch-2');
    expect(findNextPlayableChapter(chapters, 2)?.id).toBe('ch-4');
    expect(findNextPlayableChapter(chapters, 4)).toBeNull();
  });
});
