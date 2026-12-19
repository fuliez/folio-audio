import { describe, expect, it } from 'vitest';
import { calculateBookProgress, clampPlaybackRate, formatTime } from '@shared/timeCalc';
import type { Chapter } from '@shared/types';

describe('timeCalc', () => {
  it('clamps playback rate to 0.5x - 3.0x with 0.1x precision', () => {
    expect(clampPlaybackRate(0.2)).toBe(0.5);
    expect(clampPlaybackRate(4.5)).toBe(3.0);
    expect(clampPlaybackRate(1.26)).toBe(1.3);
  });

  it('calculates completion percentage and speed-adjusted remaining time accounting for skips', () => {
    const chapters: Chapter[] = [
      {
        id: 'c1',
        bookId: 'b1',
        chapterIndex: 0,
        title: 'Ch1',
        filePath: '1.mp3',
        startOffsetSec: 0,
        durationSec: 120,
        isSkipped: false
      },
      {
        id: 'c2',
        bookId: 'b1',
        chapterIndex: 1,
        title: 'Ch2',
        filePath: '2.mp3',
        startOffsetSec: 0,
        durationSec: 120,
        isSkipped: false
      }
    ];

    // intro 10s + outro 10s => 100s effective per chapter => 200s total effective
    const stats = calculateBookProgress(
      {
        currentChapterId: 'c2',
        currentPositionSec: 60, // 50s into effective window [10..110]
        playbackRate: 2.0,
        useGlobalSkip: false,
        introSkipSec: 10,
        outroSkipSec: 10
      },
      chapters,
      { globalIntroSkipSec: 0, globalOutroSkipSec: 0 }
    );

    expect(stats.totalEffectiveAudioSec).toBe(200);
    expect(stats.listenedEffectiveAudioSec).toBe(150);
    expect(stats.remainingEffectiveAudioSec).toBe(50);
    expect(stats.remainingRealSec).toBe(25); // 50s / 2.0x
    expect(stats.progressPercent).toBe(75);
  });

  it('formats timestamps cleanly', () => {
    expect(formatTime(65)).toBe('01:05');
    expect(formatTime(3661)).toBe('1:01:01');
  });
});
