import { useEffect, useRef, useState } from 'react';
import {
  BookmarkPlus,
  Gauge,
  Moon,
  Pause,
  Play,
  RotateCcw,
  RotateCw,
  Scissors,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX
} from 'lucide-react';
import { computeEffectiveChapterBounds, resolveBookSkipRule } from '@shared/skipEngine';
import { formatTime } from '@shared/timeCalc';
import { audioController } from '../audio/AudioController';
import { useSleepTimerStore } from '../audio/SleepTimer';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { BookCover } from './BookCover';
import { QuickBookmarkPopover } from './QuickBookmarkPopover';
import { SleepTimerPopover } from './SleepTimerPopover';

const SPEED_PRESETS = [0.8, 1.0, 1.2, 1.5, 1.8, 2.0, 2.5, 3.0];

interface PlayerBarProps {
  bookmarkTriggerNonce: number;
  sleepTimerTriggerNonce: number;
}

export function PlayerBar({
  bookmarkTriggerNonce,
  sleepTimerTriggerNonce
}: PlayerBarProps) {
  const { books, selectBook } = useLibraryStore();
  const {
    bookId,
    chapterId,
    isPlaying,
    currentTimeSec,
    durationSec,
    playbackRate,
    volume,
    muted,
    error,
    skipNotice
  } = usePlayerStore();
  const { settings } = useSettingsStore();
  const sleepTimer = useSleepTimerStore();

  const [speedPopoverOpen, setSpeedPopoverOpen] = useState(false);
  const [sleepPopoverOpen, setSleepPopoverOpen] = useState(false);
  const [bookmarkPopoverOpen, setBookmarkPopoverOpen] = useState(false);

  const [draggingTime, setDraggingTime] = useState<number | null>(null);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [hoverPercent, setHoverPercent] = useState<number>(0);

  const trackRef = useRef<HTMLDivElement | null>(null);
  const speedBoxRef = useRef<HTMLDivElement | null>(null);
  const lastBookmarkNonceRef = useRef(0);
  const lastSleepTimerNonceRef = useRef(0);

  const activeBook = books.find((b) => b.id === bookId) ?? null;
  const activeChapter = activeBook?.chapters.find((c) => c.id === chapterId) ?? null;

  // Strictly react ONLY when a brand-new B / S keypress increments the nonce
  useEffect(() => {
    if (bookmarkTriggerNonce === lastBookmarkNonceRef.current) return;
    lastBookmarkNonceRef.current = bookmarkTriggerNonce;
    const { bookId: curBookId, chapterId: curChapterId } = usePlayerStore.getState();
    if (curBookId && curChapterId) {
      setSpeedPopoverOpen(false);
      setSleepPopoverOpen(false);
      setBookmarkPopoverOpen((prev) => !prev);
    }
  }, [bookmarkTriggerNonce]);

  useEffect(() => {
    if (sleepTimerTriggerNonce === lastSleepTimerNonceRef.current) return;
    lastSleepTimerNonceRef.current = sleepTimerTriggerNonce;
    setSpeedPopoverOpen(false);
    setBookmarkPopoverOpen(false);
    setSleepPopoverOpen((v) => !v);
  }, [sleepTimerTriggerNonce]);

  useEffect(() => {
    if (!speedPopoverOpen) return;
    const onDown = (e: MouseEvent) => {
      if (speedBoxRef.current && !speedBoxRef.current.contains(e.target as Node)) {
        setSpeedPopoverOpen(false);
      }
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [speedPopoverOpen]);

  const effectiveDuration = durationSec > 0 ? durationSec : activeChapter?.durationSec ?? 0;
  const displayedTime = draggingTime !== null ? draggingTime : currentTimeSec;
  const progressPercent =
    effectiveDuration > 0
      ? Math.min(100, Math.max(0, (displayedTime / effectiveDuration) * 100))
      : 0;

  const bounds =
    activeBook && effectiveDuration > 0
      ? computeEffectiveChapterBounds(
          effectiveDuration,
          resolveBookSkipRule(activeBook, settings)
        )
      : null;

  const introSkipPct =
    bounds && !bounds.bypassed && effectiveDuration > 0
      ? Math.min(100, (bounds.effectiveIntroSkipSec / effectiveDuration) * 100)
      : 0;
  const outroSkipPct =
    bounds && !bounds.bypassed && effectiveDuration > 0
      ? Math.min(100, (bounds.effectiveOutroSkipSec / effectiveDuration) * 100)
      : 0;

  const calcTimeFromClientX = (clientX: number): { sec: number; pct: number } => {
    const rect = trackRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0 || effectiveDuration <= 0) return { sec: 0, pct: 0 };
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    return { sec: ratio * effectiveDuration, pct: ratio * 100 };
  };

  const handleTrackPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeChapter || effectiveDuration <= 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    const { sec } = calcTimeFromClientX(e.clientX);
    setDraggingTime(sec);
  };

  const handleTrackPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!activeChapter || effectiveDuration <= 0) return;
    const { sec, pct } = calcTimeFromClientX(e.clientX);
    setHoverTime(sec);
    setHoverPercent(pct);
    if (draggingTime !== null) {
      setDraggingTime(sec);
    }
  };

  const handleTrackPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (draggingTime === null) return;
    const { sec } = calcTimeFromClientX(e.clientX);
    setDraggingTime(null);
    audioController.seekTo(sec);
  };

  const remainingInChapter = Math.max(0, effectiveDuration - displayedTime);

  return (
    <footer
      className="h-[88px] shrink-0 border-t border-[var(--border-subtle)] px-5 flex items-center justify-between gap-4 relative z-20 backdrop-blur-md"
      style={{ backgroundColor: 'var(--bg-player)' }}
    >
      {/* Floating notice for intro/outro skips, auto-rewind, volume, or errors */}
      {(skipNotice || error) && (
        <div
          className={`absolute -top-9 left-1/2 -translate-x-1/2 px-3.5 py-1 rounded-full text-xs font-medium shadow-md border flex items-center gap-1.5 pointer-events-none ${
            error
              ? 'bg-[var(--danger-soft)] border-[var(--danger)]/40 text-[var(--danger)]'
              : 'bg-[var(--bg-surface)] border-[var(--accent)]/40 text-[var(--accent)]'
          }`}
        >
          {!error && <Scissors className="w-3 h-3" />}
          <span>{error ?? skipNotice}</span>
        </div>
      )}

      {/* Left: Now Playing Meta */}
      <div className="w-60 min-w-0 flex items-center gap-3">
        {activeBook && activeChapter ? (
          <button
            type="button"
            onClick={() => selectBook(activeBook.id)}
            className="flex items-center gap-3 min-w-0 text-left group cursor-pointer"
          >
            <BookCover title={activeBook.title} coverPath={activeBook.coverPath} size="xs" />
            <div className="min-w-0">
              <div className="text-sm font-semibold truncate text-[var(--text-primary)] group-hover:text-[var(--accent)] transition-colors">
                {activeBook.title}
              </div>
              <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                {activeChapter.chapterIndex + 1}. {activeChapter.title}
              </div>
            </div>
          </button>
        ) : (
          <div className="text-xs text-[var(--text-muted)]">尚未选择有声书</div>
        )}
      </div>

      {/* Center: Transport + Scrub Timeline */}
      <div className="flex-1 max-w-2xl flex flex-col items-center gap-1.5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            disabled={!activeChapter}
            onClick={() => void audioController.prevChapter()}
            title="上一章 (Shift + ←)"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <SkipBack className="w-4 h-4" />
          </button>

          <button
            type="button"
            disabled={!activeChapter}
            onClick={() => audioController.skipBy(-settings.rewindStepSec)}
            title={`后退 ${settings.rewindStepSec} 秒 (←)`}
            className="flex items-center gap-0.5 px-2 py-1 rounded-lg text-xs font-medium tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{settings.rewindStepSec}</span>
          </button>

          <button
            type="button"
            disabled={!activeChapter && books.length === 0}
            onClick={() => void audioController.togglePlay()}
            title={isPlaying ? '暂停 (Space)' : '播放 (Space)'}
            className="w-9 h-9 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] disabled:opacity-40 flex items-center justify-center shadow-sm transition-transform active:scale-95 cursor-pointer"
          >
            {isPlaying ? (
              <Pause className="w-4 h-4 fill-current" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" />
            )}
          </button>

          <button
            type="button"
            disabled={!activeChapter}
            onClick={() => audioController.skipBy(settings.forwardStepSec)}
            title={`前进 ${settings.forwardStepSec} 秒 (→)`}
            className="flex items-center gap-0.5 px-2 py-1 rounded-lg text-xs font-medium tabular-nums text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <span>{settings.forwardStepSec}</span>
            <RotateCw className="w-3.5 h-3.5" />
          </button>

          <button
            type="button"
            disabled={!activeChapter}
            onClick={() => void audioController.nextChapter()}
            title="下一章 (Shift + →)"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-40 transition-colors cursor-pointer"
          >
            <SkipForward className="w-4 h-4" />
          </button>
        </div>

        {/* Timeline Row */}
        <div className="w-full flex items-center gap-2.5">
          <span className="w-12 text-right text-[11px] tabular-nums text-[var(--text-muted)]">
            {formatTime(displayedTime)}
          </span>

          <div
            ref={trackRef}
            onPointerDown={handleTrackPointerDown}
            onPointerMove={handleTrackPointerMove}
            onPointerUp={handleTrackPointerUp}
            onPointerLeave={() => setHoverTime(null)}
            className="relative flex-1 h-5 flex items-center cursor-pointer group"
          >
            {/* Hover preview tooltip */}
            {hoverTime !== null && activeChapter && (
              <div
                style={{ left: `${hoverPercent}%` }}
                className="absolute -top-6 -translate-x-1/2 px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[10px] tabular-nums text-[var(--text-primary)] shadow-sm pointer-events-none"
              >
                {formatTime(hoverTime)}
              </div>
            )}

            {/* Base bar */}
            <div className="relative w-full h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden group-hover:h-2 transition-all">
              {introSkipPct > 0 && (
                <div
                  title={`片头跳过区间 (${bounds?.effectiveIntroSkipSec}s)`}
                  style={{ width: `${introSkipPct}%` }}
                  className="absolute inset-y-0 left-0 bg-[var(--skip-zone)]"
                />
              )}
              {outroSkipPct > 0 && (
                <div
                  title={`片尾跳过区间 (${bounds?.effectiveOutroSkipSec}s)`}
                  style={{ width: `${outroSkipPct}%` }}
                  className="absolute inset-y-0 right-0 bg-[var(--skip-zone)]"
                />
              )}
              <div
                style={{ width: `${progressPercent}%` }}
                className="absolute inset-y-0 left-0 bg-[var(--accent)] rounded-full"
              />
            </div>

            {/* Scrubber thumb */}
            {activeChapter && (
              <div
                style={{ left: `${progressPercent}%` }}
                className="absolute w-3 h-3 -ml-1.5 rounded-full bg-[var(--accent)] shadow-sm opacity-0 group-hover:opacity-100 transition-opacity pointer-events-none"
              />
            )}
          </div>

          <span
            title={`本章剩余 ${formatTime(remainingInChapter)}`}
            className="w-12 text-left text-[11px] tabular-nums text-[var(--text-muted)]"
          >
            -{formatTime(remainingInChapter)}
          </span>
        </div>
      </div>

      {/* Right: Bookmark, Sleep Timer, Speed, Volume */}
      <div className="w-80 flex items-center justify-end gap-2">
        {/* Quick Bookmark */}
        <div className="relative">
          <button
            type="button"
            disabled={!activeChapter}
            onClick={(e) => {
              e.currentTarget.blur();
              setSpeedPopoverOpen(false);
              setSleepPopoverOpen(false);
              setBookmarkPopoverOpen((v) => !v);
            }}
            title="在当前时间点添加书签 (B)"
            className={`p-1.5 rounded-lg transition-colors cursor-pointer disabled:opacity-40 ${
              bookmarkPopoverOpen
                ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            <BookmarkPlus className="w-4 h-4" />
          </button>

          <QuickBookmarkPopover
            open={bookmarkPopoverOpen}
            onClose={() => setBookmarkPopoverOpen(false)}
            bookId={activeBook?.id ?? null}
            chapterId={activeChapter?.id ?? null}
            chapterTitle={activeChapter?.title ?? ''}
            positionSec={displayedTime}
          />
        </div>

        {/* Sleep Timer */}
        <div className="relative">
          <button
            type="button"
            onClick={(e) => {
              e.currentTarget.blur();
              setSpeedPopoverOpen(false);
              setBookmarkPopoverOpen(false);
              setSleepPopoverOpen((v) => !v);
            }}
            title="睡眠定时器 (S)"
            className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1 cursor-pointer tabular-nums ${
              sleepTimer.mode !== 'off'
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] border border-[var(--accent)]/35'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            <Moon className={`w-3.5 h-3.5 ${sleepTimer.isFadingOut ? 'animate-pulse' : ''}`} />
            {sleepTimer.mode !== 'off' && (
              <span>
                {sleepTimer.remainingSec !== null
                  ? formatTime(Math.ceil(sleepTimer.remainingSec))
                  : '本章末'}
              </span>
            )}
          </button>

          <SleepTimerPopover
            open={sleepPopoverOpen}
            onClose={() => setSleepPopoverOpen(false)}
            hasActiveTrack={Boolean(activeChapter)}
          />
        </div>

        {/* Playback Speed */}
        <div className="relative" ref={speedBoxRef}>
          <button
            type="button"
            onClick={() => {
              setSleepPopoverOpen(false);
              setBookmarkPopoverOpen(false);
              setSpeedPopoverOpen((v) => !v);
            }}
            title="倍速播放（0.5x ~ 3.0x，变速不变调，快捷键 [ / ]）"
            className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold tabular-nums border transition-colors flex items-center gap-1 cursor-pointer ${
              playbackRate !== 1.0
                ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            <Gauge className="w-3.5 h-3.5" />
            <span>{playbackRate.toFixed(1)}x</span>
          </button>

          {speedPopoverOpen && (
            <div
              className="absolute right-0 bottom-12 w-64 p-4 rounded-2xl border border-[var(--border-strong)] z-40 backdrop-blur-xl"
              style={{
                backgroundColor: 'color-mix(in srgb, var(--raw-surface) 94%, transparent)',
                boxShadow: 'var(--shadow-soft)'
              }}
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold">播放倍速（变速不变调）</span>
                <span className="text-sm font-bold tabular-nums text-[var(--accent)]">
                  {playbackRate.toFixed(1)}x
                </span>
              </div>

              <div className="mt-3 flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => audioController.setPlaybackRate(playbackRate - 0.1)}
                  className="w-7 h-7 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] text-sm font-bold cursor-pointer"
                >
                  -
                </button>
                <input
                  type="range"
                  min={0.5}
                  max={3.0}
                  step={0.1}
                  value={playbackRate}
                  onChange={(e) => audioController.setPlaybackRate(Number(e.target.value))}
                  className="folio-range flex-1"
                />
                <button
                  type="button"
                  onClick={() => audioController.setPlaybackRate(playbackRate + 0.1)}
                  className="w-7 h-7 rounded-lg bg-[var(--bg-elevated)] hover:bg-[var(--bg-surface-hover)] text-sm font-bold cursor-pointer"
                >
                  +
                </button>
              </div>

              <div className="mt-3 grid grid-cols-4 gap-1.5">
                {SPEED_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => audioController.setPlaybackRate(preset)}
                    className={`py-1 rounded-lg text-xs tabular-nums transition-colors cursor-pointer ${
                      Math.abs(playbackRate - preset) < 0.01
                        ? 'bg-[var(--accent)] text-[var(--accent-foreground)] font-semibold'
                        : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    {preset.toFixed(1)}x
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Volume */}
        <div className="flex items-center gap-1.5 w-24">
          <button
            type="button"
            onClick={() => audioController.toggleMute()}
            title={muted || volume === 0 ? '取消静音 (M)' : '静音 (M)'}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          >
            {muted || volume === 0 ? (
              <VolumeX className="w-4 h-4" />
            ) : (
              <Volume2 className="w-4 h-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.02}
            value={muted ? 0 : volume}
            onChange={(e) => audioController.setVolume(Number(e.target.value))}
            className="folio-range w-full"
            aria-label="音量"
          />
        </div>
      </div>
    </footer>
  );
}
