import { create } from 'zustand';
import { computeEffectiveChapterBounds, resolveBookSkipRule } from '@shared/skipEngine';
import { clampPlaybackRate } from '@shared/timeCalc';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSettingsStore } from '../store/useSettingsStore';

export type SleepTimerMode = 'off' | 'duration' | 'end-of-chapter';

export interface SleepTimerState {
  mode: SleepTimerMode;
  endsAtMs: number | null;
  remainingSec: number | null;
  isFadingOut: boolean;
  setStatePatch: (patch: Partial<SleepTimerState>) => void;
}

export const useSleepTimerStore = create<SleepTimerState>((set) => ({
  mode: 'off',
  endsAtMs: null,
  remainingSec: null,
  isFadingOut: false,
  setStatePatch: (patch) => set((prev) => ({ ...prev, ...patch }))
}));

export interface SleepTimerAudioBridge {
  setFadeMultiplier: (multiplier: number) => void;
  pauseForSleepTimer: (rewindSec: number) => void;
}

class SleepTimerManager {
  private ticker: ReturnType<typeof setInterval> | null = null;
  private bridge: SleepTimerAudioBridge | null = null;

  public attachBridge(bridge: SleepTimerAudioBridge): void {
    this.bridge = bridge;
  }

  public startDuration(minutes: number): void {
    const safeMin = Math.max(1, Math.min(360, Math.round(minutes)));
    const endsAtMs = Date.now() + safeMin * 60 * 1000;
    this.bridge?.setFadeMultiplier(1.0);

    useSleepTimerStore.getState().setStatePatch({
      mode: 'duration',
      endsAtMs,
      remainingSec: safeMin * 60,
      isFadingOut: false
    });

    this.ensureTicker();
    useLibraryStore.getState().showToast(`已开启睡眠定时：${safeMin} 分钟后渐弱停止`, 'info');
  }

  public startEndOfChapter(): void {
    this.bridge?.setFadeMultiplier(1.0);
    useSleepTimerStore.getState().setStatePatch({
      mode: 'end-of-chapter',
      endsAtMs: null,
      remainingSec: this.computeChapterRemainingRealSec(),
      isFadingOut: false
    });

    this.ensureTicker();
    useLibraryStore.getState().showToast('已开启睡眠定时：播完当前章节后渐弱停止', 'info');
  }

  public extendMinutes(deltaMinutes: number): void {
    const state = useSleepTimerStore.getState();
    if (state.mode !== 'duration' || !state.endsAtMs) return;
    const nextEndsAt = Math.max(Date.now() + 10_000, state.endsAtMs + deltaMinutes * 60 * 1000);
    const remainingSec = Math.max(0, (nextEndsAt - Date.now()) / 1000);
    this.bridge?.setFadeMultiplier(1.0);
    useSleepTimerStore.getState().setStatePatch({
      endsAtMs: nextEndsAt,
      remainingSec,
      isFadingOut: false
    });
  }

  public cancel(silent = false): void {
    if (this.ticker) {
      clearInterval(this.ticker);
      this.ticker = null;
    }
    this.bridge?.setFadeMultiplier(1.0);
    const wasActive = useSleepTimerStore.getState().mode !== 'off';
    useSleepTimerStore.getState().setStatePatch({
      mode: 'off',
      endsAtMs: null,
      remainingSec: null,
      isFadingOut: false
    });
    if (!silent && wasActive) {
      useLibraryStore.getState().showToast('已取消睡眠定时', 'info');
    }
  }

  public isEndOfChapterActive(): boolean {
    return useSleepTimerStore.getState().mode === 'end-of-chapter';
  }

  public consumeEndOfChapterStop(): boolean {
    if (useSleepTimerStore.getState().mode !== 'end-of-chapter') {
      return false;
    }
    this.cancel(true);
    useLibraryStore.getState().showToast('当前章节已播完，睡眠定时已停止', 'info');
    return true;
  }

  private ensureTicker(): void {
    if (this.ticker) return;
    this.ticker = setInterval(() => this.tick(), 120);
  }

  private computeChapterRemainingRealSec(): number | null {
    const player = usePlayerStore.getState();
    if (!player.bookId || !player.chapterId) return null;
    const book = useLibraryStore.getState().books.find((b) => b.id === player.bookId);
    const chapter = book?.chapters.find((c) => c.id === player.chapterId);
    if (!book || !chapter) return null;

    const settings = useSettingsStore.getState().settings;
    const duration = player.durationSec > 0 ? player.durationSec : chapter.durationSec;
    if (duration <= 0) return null;

    const rule = resolveBookSkipRule(book, settings);
    const bounds = computeEffectiveChapterBounds(duration, rule);
    const audioRemaining = Math.max(0, bounds.playableEndSec - player.currentTimeSec);
    return audioRemaining / clampPlaybackRate(player.playbackRate);
  }

  private tick(): void {
    const state = useSleepTimerStore.getState();
    const fadeSec = Math.max(0, useSettingsStore.getState().settings.sleepTimerFadeSec);

    if (state.mode === 'off') {
      this.cancel(true);
      return;
    }

    if (state.mode === 'duration' && state.endsAtMs !== null) {
      const remaining = Math.max(0, (state.endsAtMs - Date.now()) / 1000);

      if (remaining <= 0) {
        const rewindSec = fadeSec > 0 ? Math.min(5, Math.round(fadeSec / 2)) : 0;
        this.bridge?.pauseForSleepTimer(rewindSec);
        this.cancel(true);
        useLibraryStore.getState().showToast('睡眠定时已结束，已为您轻柔暂停', 'info');
        return;
      }

      const isPlaying = usePlayerStore.getState().isPlaying;
      if (fadeSec > 0 && remaining <= fadeSec && isPlaying) {
        // Quadratic ease-out feels more natural to human hearing than abrupt linear drop
        const ratio = Math.max(0, Math.min(1, remaining / fadeSec));
        this.bridge?.setFadeMultiplier(ratio * ratio);
        useSleepTimerStore.getState().setStatePatch({
          remainingSec: remaining,
          isFadingOut: true
        });
      } else {
        this.bridge?.setFadeMultiplier(1.0);
        useSleepTimerStore.getState().setStatePatch({
          remainingSec: remaining,
          isFadingOut: false
        });
      }
      return;
    }

    if (state.mode === 'end-of-chapter') {
      const remainingReal = this.computeChapterRemainingRealSec();
      const isPlaying = usePlayerStore.getState().isPlaying;

      if (
        remainingReal !== null &&
        fadeSec > 0 &&
        remainingReal <= fadeSec &&
        isPlaying
      ) {
        const ratio = Math.max(0, Math.min(1, remainingReal / fadeSec));
        this.bridge?.setFadeMultiplier(ratio * ratio);
        useSleepTimerStore.getState().setStatePatch({
          remainingSec: remainingReal,
          isFadingOut: true
        });
      } else {
        this.bridge?.setFadeMultiplier(1.0);
        useSleepTimerStore.getState().setStatePatch({
          remainingSec: remainingReal,
          isFadingOut: false
        });
      }
    }
  }
}

export const sleepTimerManager = new SleepTimerManager();
