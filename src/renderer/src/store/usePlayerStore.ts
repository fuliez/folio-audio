import { create } from 'zustand';
import { clampPlaybackRate } from '@shared/timeCalc';

export interface PlayerState {
  bookId: string | null;
  chapterId: string | null;
  isPlaying: boolean;
  currentTimeSec: number;
  durationSec: number;
  playbackRate: number;
  volume: number;
  muted: boolean;
  isBuffering: boolean;
  error: string | null;
  skipNotice: string | null;

  setStatePatch: (patch: Partial<PlayerState>) => void;
  setSkipNotice: (notice: string | null) => void;
  reset: () => void;
}

let skipNoticeTimer: ReturnType<typeof setTimeout> | null = null;

export const usePlayerStore = create<PlayerState>((set) => ({
  bookId: null,
  chapterId: null,
  isPlaying: false,
  currentTimeSec: 0,
  durationSec: 0,
  playbackRate: 1.0,
  volume: 1.0,
  muted: false,
  isBuffering: false,
  error: null,
  skipNotice: null,

  setStatePatch: (patch) =>
    set((prev) => ({
      ...prev,
      ...patch,
      playbackRate:
        patch.playbackRate !== undefined
          ? clampPlaybackRate(patch.playbackRate)
          : prev.playbackRate
    })),

  setSkipNotice: (notice) => {
    if (skipNoticeTimer) clearTimeout(skipNoticeTimer);
    set({ skipNotice: notice });
    if (notice) {
      skipNoticeTimer = setTimeout(() => {
        set({ skipNotice: null });
      }, 2800);
    }
  },

  reset: () =>
    set({
      bookId: null,
      chapterId: null,
      isPlaying: false,
      currentTimeSec: 0,
      durationSec: 0,
      isBuffering: false,
      error: null,
      skipNotice: null
    })
}));
