import { useEffect, useRef, useState } from 'react';
import { BookMarked, Moon, Plus, X } from 'lucide-react';
import { formatTime } from '@shared/timeCalc';
import { sleepTimerManager, useSleepTimerStore } from '../audio/SleepTimer';
import { useSettingsStore } from '../store/useSettingsStore';

interface SleepTimerPopoverProps {
  open: boolean;
  onClose: () => void;
  hasActiveTrack: boolean;
}

const PRESET_MINUTES = [15, 30, 45, 60];

export function SleepTimerPopover({
  open,
  onClose,
  hasActiveTrack
}: SleepTimerPopoverProps) {
  const { mode, remainingSec, isFadingOut } = useSleepTimerStore();
  const { settings } = useSettingsStore();
  const [customMin, setCustomMin] = useState('20');
  const panelRef = useRef<HTMLDivElement | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (panelRef.current && !panelRef.current.contains(e.target as Node)) {
        onCloseRef.current();
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onCloseRef.current();
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  if (!open) return null;

  const startCustom = () => {
    const val = Number.parseInt(customMin, 10);
    if (!Number.isFinite(val) || val < 1) return;
    sleepTimerManager.startDuration(val);
    onClose();
  };

  return (
    <div
      ref={panelRef}
      className="absolute right-0 bottom-12 w-72 p-4 rounded-2xl border border-[var(--border-strong)] z-40 backdrop-blur-xl"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--raw-surface) 94%, transparent)',
        boxShadow: 'var(--shadow-soft)'
      }}
    >
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-semibold">
          <Moon className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>睡眠定时器 (Sleep Timer)</span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-1 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {/* Active timer banner */}
      {mode !== 'off' && (
        <div className="mt-3 p-3 rounded-xl bg-[var(--accent-soft)] border border-[var(--accent)]/30">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-[var(--accent)]">
              {mode === 'end-of-chapter'
                ? '播完当前章节后停止'
                : isFadingOut
                  ? '音量正在渐弱...'
                  : '倒计时进行中'}
            </span>
            <span className="text-sm font-bold tabular-nums text-[var(--accent)]">
              {remainingSec !== null ? formatTime(Math.ceil(remainingSec)) : '--:--'}
            </span>
          </div>

          <div className="mt-2.5 flex items-center gap-2">
            {mode === 'duration' && (
              <button
                type="button"
                onClick={() => sleepTimerManager.extendMinutes(5)}
                className="flex-1 flex items-center justify-center gap-1 py-1 rounded-lg text-xs font-medium bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                <span>延长 5 分钟</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                sleepTimerManager.cancel();
                onClose();
              }}
              className="flex-1 py-1 rounded-lg text-xs font-medium bg-[var(--danger-soft)] text-[var(--danger)] hover:opacity-90 cursor-pointer"
            >
              取消定时
            </button>
          </div>
        </div>
      )}

      {/* Quick presets */}
      <div className="mt-3 grid grid-cols-2 gap-2">
        {PRESET_MINUTES.map((min) => (
          <button
            key={min}
            type="button"
            onClick={() => {
              sleepTimerManager.startDuration(min);
              onClose();
            }}
            className="py-2 rounded-xl text-xs font-medium bg-[var(--bg-elevated)] hover:bg-[var(--accent)] hover:text-[var(--accent-foreground)] text-[var(--text-primary)] transition-colors cursor-pointer tabular-nums"
          >
            {min} 分钟
          </button>
        ))}
      </div>

      {/* End of Chapter */}
      <button
        type="button"
        disabled={!hasActiveTrack}
        onClick={() => {
          sleepTimerManager.startEndOfChapter();
          onClose();
        }}
        className={`mt-2 w-full flex items-center justify-center gap-1.5 py-2.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer disabled:opacity-40 ${
          mode === 'end-of-chapter'
            ? 'bg-[var(--accent)] text-[var(--accent-foreground)] border-transparent'
            : 'bg-[var(--bg-app)]/70 border-[var(--border-strong)] text-[var(--text-primary)] hover:border-[var(--accent)]'
        }`}
      >
        <BookMarked className="w-3.5 h-3.5" />
        <span>播完当前章节后停止</span>
      </button>

      {/* Custom minutes */}
      <div className="mt-3 flex items-center gap-2">
        <input
          type="number"
          min={1}
          max={360}
          value={customMin}
          onChange={(e) => setCustomMin(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') startCustom();
          }}
          placeholder="自定义分钟"
          className="flex-1 px-2.5 py-1.5 rounded-lg text-xs tabular-nums bg-[var(--bg-app)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
        />
        <button
          type="button"
          onClick={startCustom}
          className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] cursor-pointer"
        >
          启动
        </button>
      </div>

      <div className="mt-2.5 text-[11px] text-[var(--text-muted)]">
        {settings.sleepTimerFadeSec > 0
          ? `停止前最后 ${settings.sleepTimerFadeSec} 秒平滑渐弱音量并轻柔暂停`
          : '定时结束时直接暂停播放'}
      </div>
    </div>
  );
}
