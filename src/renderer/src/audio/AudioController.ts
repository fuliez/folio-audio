import {
  computeEffectiveChapterBounds,
  findInitialPlayableChapter,
  findNextPlayableChapter,
  findPrevPlayableChapter,
  resolveBookSkipRule,
  shouldTriggerOutroSkip
} from '@shared/skipEngine';
import { clampPlaybackRate } from '@shared/timeCalc';
import type { BookWithChapters, Chapter } from '@shared/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { sleepTimerManager } from './SleepTimer';

class AudioController {
  private readonly audio: HTMLAudioElement;
  private loadedFilePath: string | null = null;
  private userManuallyEnteredOutro = false;
  private isTransitioningChapter = false;
  private lastPersistAt = 0;
  private lastPausedAt: number | null = null;
  private suppressPauseTimestamp = false;
  private tickInterval: ReturnType<typeof setInterval> | null = null;
  private fadeMultiplier = 1.0;

  public constructor() {
    this.audio = new Audio();
    this.audio.preload = 'metadata';
    this.enforcePreservesPitch();
    this.bindAudioEvents();

    sleepTimerManager.attachBridge({
      setFadeMultiplier: (multiplier) => this.setFadeMultiplier(multiplier),
      pauseForSleepTimer: (rewindSec) => this.pauseForSleepTimer(rewindSec)
    });
  }

  private enforcePreservesPitch(): void {
    this.audio.preservesPitch = true;
    const legacy = this.audio as HTMLAudioElement & { webkitPreservesPitch?: boolean };
    if ('webkitPreservesPitch' in legacy) {
      legacy.webkitPreservesPitch = true;
    }
  }

  private bindAudioEvents(): void {
    this.audio.addEventListener('play', () => {
      this.enforcePreservesPitch();
      this.lastPausedAt = null;
      usePlayerStore.getState().setStatePatch({ isPlaying: true, error: null });
      this.startTickLoop();
    });

    this.audio.addEventListener('pause', () => {
      if (!this.suppressPauseTimestamp && !this.isTransitioningChapter) {
        this.lastPausedAt = Date.now();
      }
      this.suppressPauseTimestamp = false;
      usePlayerStore.getState().setStatePatch({ isPlaying: false });
      this.stopTickLoop();
      this.persistCurrentProgress(true);
    });

    this.audio.addEventListener('waiting', () => {
      usePlayerStore.getState().setStatePatch({ isBuffering: true });
    });

    this.audio.addEventListener('canplay', () => {
      usePlayerStore.getState().setStatePatch({ isBuffering: false });
    });

    this.audio.addEventListener('loadedmetadata', () => {
      const ctx = this.getActiveContext();
      if (!ctx) return;
      if (ctx.chapter.durationSec <= 0 && Number.isFinite(this.audio.duration)) {
        const realDuration = Math.max(0, this.audio.duration - ctx.chapter.startOffsetSec);
        useLibraryStore
          .getState()
          .updateChapterDurationLocal(ctx.book.id, ctx.chapter.id, realDuration);
        usePlayerStore.getState().setStatePatch({ durationSec: realDuration });
      }
    });

    this.audio.addEventListener('timeupdate', () => {
      this.handlePlaybackTick();
    });

    this.audio.addEventListener('ended', () => {
      if (this.isTransitioningChapter) return;
      void this.handleChapterFinished('ended');
    });

    this.audio.addEventListener('error', () => {
      usePlayerStore.getState().setStatePatch({
        isPlaying: false,
        isBuffering: false,
        error: '无法播放当前音频文件，请检查本地文件是否被移动或删除'
      });
    });

    window.addEventListener('beforeunload', () => {
      this.persistCurrentProgress(true);
    });
  }

  private startTickLoop(): void {
    if (this.tickInterval) return;
    this.tickInterval = setInterval(() => {
      this.handlePlaybackTick();
    }, 150);
  }

  private stopTickLoop(): void {
    if (this.tickInterval) {
      clearInterval(this.tickInterval);
      this.tickInterval = null;
    }
  }

  private getActiveContext(): { book: BookWithChapters; chapter: Chapter } | null {
    const { bookId, chapterId } = usePlayerStore.getState();
    if (!bookId || !chapterId) return null;
    const book = useLibraryStore.getState().books.find((b) => b.id === bookId);
    if (!book) return null;
    const chapter = book.chapters.find((c) => c.id === chapterId);
    if (!chapter) return null;
    return { book, chapter };
  }

  private applyEffectiveVolume(): void {
    const { volume, muted } = usePlayerStore.getState();
    const effective = muted ? 0 : Math.min(1, Math.max(0, volume * this.fadeMultiplier));
    this.audio.volume = effective;
  }

  public setFadeMultiplier(multiplier: number): void {
    this.fadeMultiplier = Math.min(1, Math.max(0, multiplier));
    this.applyEffectiveVolume();
  }

  private pauseForSleepTimer(rewindSec: number): void {
    const ctx = this.getActiveContext();
    this.suppressPauseTimestamp = true;
    if (!this.audio.paused) {
      this.audio.pause();
    }
    this.fadeMultiplier = 1.0;
    this.applyEffectiveVolume();

    if (ctx && rewindSec > 0) {
      const settings = useSettingsStore.getState().settings;
      const bounds = computeEffectiveChapterBounds(
        ctx.chapter.durationSec,
        resolveBookSkipRule(ctx.book, settings)
      );
      const currentLocal = usePlayerStore.getState().currentTimeSec;
      const rewound = Math.max(bounds.playableStartSec, currentLocal - rewindSec);
      this.audio.currentTime = ctx.chapter.startOffsetSec + rewound;
      usePlayerStore.getState().setStatePatch({ currentTimeSec: rewound });
      useLibraryStore.getState().syncBookProgressLocal(ctx.book.id, ctx.chapter.id, rewound);
      this.persistCurrentProgress(true);
    }
  }

  public syncFromSettings(): void {
    const { volume, muted } = useSettingsStore.getState().settings;
    usePlayerStore.getState().setStatePatch({ volume, muted });
    this.applyEffectiveVolume();
  }

  public async playBook(bookId: string): Promise<void> {
    const book = useLibraryStore.getState().books.find((b) => b.id === bookId);
    if (!book || book.chapters.length === 0) return;

    const player = usePlayerStore.getState();
    if (player.bookId === bookId && player.chapterId) {
      await this.togglePlay();
      return;
    }

    const savedChapter = book.currentChapterId
      ? book.chapters.find((c) => c.id === book.currentChapterId && !c.isSkipped)
      : null;
    const targetChapter =
      savedChapter ?? findInitialPlayableChapter(book.chapters, book.mainStartChapterIndex);
    if (!targetChapter) return;

    const settings = useSettingsStore.getState().settings;
    const isResumingSavedChapter = savedChapter != null && book.currentPositionSec > 0;
    let resumePos = isResumingSavedChapter ? book.currentPositionSec : undefined;
    let appliedAutoRewind = 0;

    if (
      isResumingSavedChapter &&
      resumePos !== undefined &&
      settings.autoRewindEnabled &&
      book.lastPlayedAt !== null
    ) {
      const elapsedSinceLastPlaySec = (Date.now() - book.lastPlayedAt) / 1000;
      if (elapsedSinceLastPlaySec >= settings.autoRewindPauseThresholdSec) {
        const bounds = computeEffectiveChapterBounds(
          targetChapter.durationSec,
          resolveBookSkipRule(book, settings)
        );
        const rewound = Math.max(bounds.playableStartSec, resumePos - settings.autoRewindSec);
        appliedAutoRewind = Math.round(resumePos - rewound);
        resumePos = rewound;
      }
    }

    await this.loadChapter(book, targetChapter, {
      autoplay: true,
      explicitLocalPositionSec: resumePos,
      isResume: isResumingSavedChapter
    });

    if (appliedAutoRewind >= 1) {
      usePlayerStore
        .getState()
        .setSkipNotice(`断点续播已自动回退 ${appliedAutoRewind} 秒衔接上下文`);
    }
  }

  public async playChapter(
    bookId: string,
    chapterId: string,
    explicitPositionSec?: number
  ): Promise<void> {
    const book = useLibraryStore.getState().books.find((b) => b.id === bookId);
    if (!book) return;
    const chapter = book.chapters.find((c) => c.id === chapterId);
    if (!chapter) return;

    await this.loadChapter(book, chapter, {
      autoplay: true,
      explicitLocalPositionSec: explicitPositionSec,
      isResume: explicitPositionSec !== undefined
    });
  }

  public async loadChapter(
    book: BookWithChapters,
    chapter: Chapter,
    options: {
      autoplay: boolean;
      explicitLocalPositionSec?: number;
      isResume?: boolean;
    }
  ): Promise<void> {
    this.isTransitioningChapter = true;
    this.userManuallyEnteredOutro = false;
    this.lastPausedAt = null;
    this.fadeMultiplier = 1.0;

    const settings = useSettingsStore.getState().settings;
    const rule = resolveBookSkipRule(book, settings);
    const bounds = computeEffectiveChapterBounds(chapter.durationSec, rule);

    let targetLocalPos: number;
    if (options.explicitLocalPositionSec !== undefined) {
      targetLocalPos = Math.max(
        0,
        Math.min(
          chapter.durationSec > 0
            ? Math.max(0, chapter.durationSec - 0.5)
            : options.explicitLocalPositionSec,
          options.explicitLocalPositionSec
        )
      );
      if (options.isResume && !bounds.bypassed && targetLocalPos < bounds.playableStartSec) {
        targetLocalPos = bounds.playableStartSec;
      }
      this.userManuallyEnteredOutro =
        !bounds.bypassed &&
        bounds.effectiveOutroSkipSec > 0 &&
        targetLocalPos >= bounds.playableEndSec - 0.15;
    } else {
      targetLocalPos = bounds.playableStartSec;
      if (bounds.effectiveIntroSkipSec > 0) {
        usePlayerStore
          .getState()
          .setSkipNotice(`已自动跳过片头 ${bounds.effectiveIntroSkipSec} 秒`);
      } else if (bounds.bypassed && bounds.bypassReason === 'chapter_too_short') {
        usePlayerStore
          .getState()
          .setSkipNotice('本章时长较短，已触发边界保护并完整播放');
      }
    }

    const rate = clampPlaybackRate(book.playbackRate || settings.defaultPlaybackRate);
    usePlayerStore.getState().setStatePatch({
      bookId: book.id,
      chapterId: chapter.id,
      currentTimeSec: targetLocalPos,
      durationSec: chapter.durationSec,
      playbackRate: rate,
      error: null,
      isBuffering: true
    });

    const targetAudioTime = chapter.startOffsetSec + targetLocalPos;

    try {
      if (this.loadedFilePath === chapter.filePath && this.audio.readyState >= 1) {
        this.audio.currentTime = targetAudioTime;
      } else {
        this.loadedFilePath = chapter.filePath;
        const url = window.folioApi.getMediaUrl(chapter.filePath);
        await new Promise<void>((resolve, reject) => {
          const onLoaded = () => {
            cleanup();
            resolve();
          };
          const onError = () => {
            cleanup();
            reject(new Error('音频加载失败'));
          };
          const cleanup = () => {
            this.audio.removeEventListener('loadedmetadata', onLoaded);
            this.audio.removeEventListener('error', onError);
          };
          this.audio.addEventListener('loadedmetadata', onLoaded, { once: true });
          this.audio.addEventListener('error', onError, { once: true });
          this.audio.src = url;
          this.audio.load();
        });
        this.audio.currentTime = targetAudioTime;
      }

      this.audio.playbackRate = rate;
      this.enforcePreservesPitch();
      this.applyEffectiveVolume();
      usePlayerStore.getState().setStatePatch({ isBuffering: false });

      if (options.autoplay) {
        await this.audio.play();
      } else {
        this.suppressPauseTimestamp = true;
        this.audio.pause();
      }

      useLibraryStore.getState().syncBookProgressLocal(book.id, chapter.id, targetLocalPos, rate);
      this.persistCurrentProgress(true);
    } catch {
      usePlayerStore.getState().setStatePatch({
        isPlaying: false,
        isBuffering: false,
        error: '无法加载或播放此音频文件'
      });
    } finally {
      this.isTransitioningChapter = false;
    }
  }

  public async togglePlay(): Promise<void> {
    const ctx = this.getActiveContext();
    if (!ctx) {
      const firstBook = useLibraryStore.getState().books[0];
      if (firstBook) {
        await this.playBook(firstBook.id);
      }
      return;
    }

    if (this.audio.paused) {
      const settings = useSettingsStore.getState().settings;
      // Pause Auto-Rewind: gently step back a few seconds when resuming after a long pause
      if (settings.autoRewindEnabled && this.lastPausedAt !== null) {
        const pausedSec = (Date.now() - this.lastPausedAt) / 1000;
        if (pausedSec >= settings.autoRewindPauseThresholdSec) {
          const bounds = computeEffectiveChapterBounds(
            ctx.chapter.durationSec,
            resolveBookSkipRule(ctx.book, settings)
          );
          const currentLocal = usePlayerStore.getState().currentTimeSec;
          const rewound = Math.max(bounds.playableStartSec, currentLocal - settings.autoRewindSec);
          const delta = Math.round(currentLocal - rewound);
          if (delta >= 1) {
            this.audio.currentTime = ctx.chapter.startOffsetSec + rewound;
            usePlayerStore.getState().setStatePatch({ currentTimeSec: rewound });
            usePlayerStore
              .getState()
              .setSkipNotice(`暂停已超 ${settings.autoRewindPauseThresholdSec} 秒，自动回退 ${delta} 秒`);
          }
        }
      }

      this.enforcePreservesPitch();
      this.applyEffectiveVolume();
      await this.audio.play();
    } else {
      this.audio.pause();
    }
  }

  public pause(): void {
    if (!this.audio.paused) {
      this.audio.pause();
    }
  }

  public seekTo(localSeconds: number): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const maxDur =
      ctx.chapter.durationSec > 0
        ? ctx.chapter.durationSec
        : Math.max(0, (this.audio.duration || 0) - ctx.chapter.startOffsetSec);
    const clamped = Math.max(0, Math.min(maxDur, localSeconds));

    const settings = useSettingsStore.getState().settings;
    const rule = resolveBookSkipRule(ctx.book, settings);
    const bounds = computeEffectiveChapterBounds(maxDur, rule);

    this.userManuallyEnteredOutro =
      !bounds.bypassed && bounds.effectiveOutroSkipSec > 0 && clamped >= bounds.playableEndSec - 0.15;

    this.audio.currentTime = ctx.chapter.startOffsetSec + clamped;
    usePlayerStore.getState().setStatePatch({ currentTimeSec: clamped });
    useLibraryStore.getState().syncBookProgressLocal(ctx.book.id, ctx.chapter.id, clamped);
    this.persistCurrentProgress(true);
  }

  public skipBy(deltaSeconds: number): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const currentLocal = usePlayerStore.getState().currentTimeSec;
    const maxDur = ctx.chapter.durationSec;
    const nextPos = currentLocal + deltaSeconds;

    if (deltaSeconds > 0 && maxDur > 0 && nextPos >= maxDur - 0.5) {
      void this.nextChapter();
      return;
    }
    this.seekTo(nextPos);
  }

  public async nextChapter(): Promise<void> {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const next = findNextPlayableChapter(ctx.book.chapters, ctx.chapter.chapterIndex);
    if (!next) {
      useLibraryStore.getState().showToast('已经是最后一章了', 'info');
      return;
    }

    await this.loadChapter(ctx.book, next, { autoplay: true });
  }

  public async prevChapter(): Promise<void> {
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const prev = findPrevPlayableChapter(ctx.book.chapters, ctx.chapter.chapterIndex);
    if (!prev) {
      const settings = useSettingsStore.getState().settings;
      const bounds = computeEffectiveChapterBounds(
        ctx.chapter.durationSec,
        resolveBookSkipRule(ctx.book, settings)
      );
      this.seekTo(bounds.playableStartSec);
      return;
    }

    await this.loadChapter(ctx.book, prev, { autoplay: true });
  }

  public setPlaybackRate(rate: number): void {
    const clamped = clampPlaybackRate(rate);
    this.audio.playbackRate = clamped;
    this.enforcePreservesPitch();
    usePlayerStore.getState().setStatePatch({ playbackRate: clamped });

    const ctx = this.getActiveContext();
    if (ctx) {
      useLibraryStore
        .getState()
        .syncBookProgressLocal(
          ctx.book.id,
          ctx.chapter.id,
          usePlayerStore.getState().currentTimeSec,
          clamped
        );
      this.persistCurrentProgress(true);
    }
  }

  public setVolume(volume: number): void {
    const clamped = Math.min(1, Math.max(0, Math.round(volume * 100) / 100));
    const muted = clamped === 0;
    usePlayerStore.getState().setStatePatch({ volume: clamped, muted });
    this.applyEffectiveVolume();
    void useSettingsStore.getState().updateSettings({ volume: clamped, muted });
  }

  public adjustVolumeBy(delta: number): void {
    const { volume, muted } = usePlayerStore.getState();
    const base = muted ? 0 : volume;
    const next = Math.min(1, Math.max(0, Math.round((base + delta) * 100) / 100));
    this.setVolume(next);
    usePlayerStore.getState().setSkipNotice(`音量 ${Math.round(next * 100)}%`);
  }

  public toggleMute(): void {
    const { muted, volume } = usePlayerStore.getState();
    const nextMuted = !muted;
    const nextVolume = !nextMuted && volume === 0 ? 0.5 : volume;
    usePlayerStore.getState().setStatePatch({ muted: nextMuted, volume: nextVolume });
    this.applyEffectiveVolume();
    void useSettingsStore.getState().updateSettings({ muted: nextMuted, volume: nextVolume });
  }

  public stopIfBookRemoved(bookId: string): void {
    if (usePlayerStore.getState().bookId !== bookId) return;
    sleepTimerManager.cancel(true);
    this.suppressPauseTimestamp = true;
    this.audio.pause();
    this.audio.removeAttribute('src');
    this.audio.load();
    this.loadedFilePath = null;
    this.lastPausedAt = null;
    this.stopTickLoop();
    usePlayerStore.getState().reset();
  }

  private handlePlaybackTick(): void {
    if (this.isTransitioningChapter) return;
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const rawLocal = this.audio.currentTime - ctx.chapter.startOffsetSec;
    const localTime = Math.max(0, rawLocal);
    const chapterDuration =
      ctx.chapter.durationSec > 0
        ? ctx.chapter.durationSec
        : Math.max(0, (this.audio.duration || 0) - ctx.chapter.startOffsetSec);

    usePlayerStore.getState().setStatePatch({
      currentTimeSec: Math.min(localTime, chapterDuration || localTime),
      durationSec: chapterDuration
    });

    const now = Date.now();
    if (now - this.lastPersistAt >= 4000 && !this.audio.paused) {
      useLibraryStore.getState().syncBookProgressLocal(ctx.book.id, ctx.chapter.id, localTime);
      this.persistCurrentProgress(false);
    }

    if (this.audio.paused) return;

    const settings = useSettingsStore.getState().settings;
    const rule = resolveBookSkipRule(ctx.book, settings);
    const bounds = computeEffectiveChapterBounds(chapterDuration, rule);

    // 1. Check outro skip threshold
    if (
      shouldTriggerOutroSkip(localTime, bounds, {
        userManuallyEnteredOutro: this.userManuallyEnteredOutro
      })
    ) {
      void this.handleChapterFinished('outro-skip', bounds.effectiveOutroSkipSec);
      return;
    }

    // 2. Check embedded M4B chapter boundary (same backing audio file)
    if (
      chapterDuration > 0 &&
      ctx.chapter.startOffsetSec + chapterDuration < (this.audio.duration || Infinity) - 0.5 &&
      localTime >= chapterDuration - 0.08
    ) {
      void this.handleChapterFinished('ended');
    }
  }

  private async handleChapterFinished(
    reason: 'ended' | 'outro-skip',
    outroSkipSec = 0
  ): Promise<void> {
    if (this.isTransitioningChapter) return;
    const ctx = this.getActiveContext();
    if (!ctx) return;

    const next = findNextPlayableChapter(ctx.book.chapters, ctx.chapter.chapterIndex);

    // Honor "End of Current Chapter" sleep timer cleanly
    if (sleepTimerManager.consumeEndOfChapterStop()) {
      this.suppressPauseTimestamp = true;
      this.audio.pause();
      this.fadeMultiplier = 1.0;
      this.applyEffectiveVolume();

      if (next) {
        const settings = useSettingsStore.getState().settings;
        const nextBounds = computeEffectiveChapterBounds(
          next.durationSec,
          resolveBookSkipRule(ctx.book, settings)
        );
        // Stage next chapter at its playable start without autoplaying
        await this.loadChapter(ctx.book, next, {
          autoplay: false,
          explicitLocalPositionSec: nextBounds.playableStartSec
        });
      }
      return;
    }

    if (next) {
      if (reason === 'outro-skip' && outroSkipSec > 0) {
        usePlayerStore
          .getState()
          .setSkipNotice(`已跳过片尾 ${outroSkipSec} 秒并切换至下一章`);
      }
      await this.loadChapter(ctx.book, next, { autoplay: true });
    } else {
      this.suppressPauseTimestamp = true;
      this.audio.pause();
      const endPos = ctx.chapter.durationSec;
      usePlayerStore.getState().setStatePatch({
        isPlaying: false,
        currentTimeSec: endPos
      });
      useLibraryStore.getState().syncBookProgressLocal(ctx.book.id, ctx.chapter.id, endPos);
      this.persistCurrentProgress(true);
      useLibraryStore.getState().showToast(`《${ctx.book.title}》已全部收听完成`, 'success');
    }
  }

  private persistCurrentProgress(force: boolean): void {
    const ctx = this.getActiveContext();
    if (!ctx) return;
    const now = Date.now();
    if (!force && now - this.lastPersistAt < 3500) return;

    this.lastPersistAt = now;
    const { currentTimeSec, playbackRate } = usePlayerStore.getState();
    void window.folioApi.saveProgress({
      bookId: ctx.book.id,
      chapterId: ctx.chapter.id,
      positionSec: currentTimeSec,
      playbackRate
    });
  }
}

export const audioController = new AudioController();
