import { useEffect, useState } from 'react';
import { AlertTriangle, RotateCcw, Scissors } from 'lucide-react';
import { computeEffectiveChapterBounds, resolveBookSkipRule } from '@shared/skipEngine';
import type { BookWithChapters } from '@shared/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { useSettingsStore } from '../store/useSettingsStore';

interface BookSkipPanelProps {
  book: BookWithChapters;
}

export function BookSkipPanel({ book }: BookSkipPanelProps) {
  const { updateBookSkipConfig, showToast } = useLibraryStore();
  const { settings } = useSettingsStore();

  const [introInput, setIntroInput] = useState(String(book.introSkipSec));
  const [outroInput, setOutroInput] = useState(String(book.outroSkipSec));

  useEffect(() => {
    setIntroInput(String(book.introSkipSec));
    setOutroInput(String(book.outroSkipSec));
  }, [book.id, book.introSkipSec, book.outroSkipSec]);

  const activeRule = resolveBookSkipRule(book, settings);
  const shortChapterCount = book.chapters.filter(
    (ch) => !ch.isSkipped && computeEffectiveChapterBounds(ch.durationSec, activeRule).bypassed
  ).length;

  const commitCustomSkip = (nextIntro: number, nextOutro: number) => {
    const safeIntro = Math.max(0, Math.min(600, Math.round(nextIntro * 10) / 10));
    const safeOutro = Math.max(0, Math.min(600, Math.round(nextOutro * 10) / 10));
    setIntroInput(String(safeIntro));
    setOutroInput(String(safeOutro));
    void updateBookSkipConfig(book.id, {
      useGlobalSkip: false,
      introSkipSec: safeIntro,
      outroSkipSec: safeOutro
    });
  };

  return (
    <div className="rounded-2xl p-4 bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-lg bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center">
            <Scissors className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-medium">片头片尾跳过设置</div>
            <div className="text-xs text-[var(--text-muted)]">
              切换章节自动跳过片头，临近片尾无缝切入下一章（含短章边界保护）
            </div>
          </div>
        </div>

        {/* Mode toggle: Global vs Per-book */}
        <div className="flex items-center rounded-lg p-0.5 bg-[var(--bg-elevated)] border border-[var(--border-subtle)] text-xs">
          <button
            type="button"
            onClick={() => {
              void updateBookSkipConfig(book.id, { useGlobalSkip: true });
              showToast('已切换为使用全局默认跳过设置', 'info');
            }}
            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              book.useGlobalSkip
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium shadow-xs'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            遵循全局默认 ({settings.globalIntroSkipSec}s / {settings.globalOutroSkipSec}s)
          </button>
          <button
            type="button"
            onClick={() => {
              void updateBookSkipConfig(book.id, {
                useGlobalSkip: false,
                introSkipSec: book.introSkipSec || settings.globalIntroSkipSec,
                outroSkipSec: book.outroSkipSec || settings.globalOutroSkipSec
              });
            }}
            className={`px-2.5 py-1 rounded-md transition-colors cursor-pointer ${
              !book.useGlobalSkip
                ? 'bg-[var(--accent)] text-[var(--accent-foreground)] font-medium'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            单书独立配置
          </button>
        </div>
      </div>

      {/* Controls */}
      <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Intro skip */}
        <div className="rounded-xl p-3 bg-[var(--bg-app)]/60 border border-[var(--border-subtle)]">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              跳过片头（秒）
            </label>
            <div className="flex items-center gap-1">
              {[0, 10, 15, 30].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => commitCustomSkip(sec, activeRule.outroSkipSec)}
                  className={`px-2 py-0.5 rounded text-[11px] tabular-nums transition-colors cursor-pointer ${
                    !book.useGlobalSkip && book.introSkipSec === sec
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] font-medium'
                      : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={600}
              step={1}
              value={book.useGlobalSkip ? settings.globalIntroSkipSec : introInput}
              onChange={(e) => {
                setIntroInput(e.target.value);
                const val = Number.parseFloat(e.target.value);
                if (Number.isFinite(val) && val >= 0) {
                  commitCustomSkip(val, book.useGlobalSkip ? settings.globalOutroSkipSec : book.outroSkipSec);
                }
              }}
              className="w-24 px-2.5 py-1.5 rounded-lg text-sm tabular-nums bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <span className="text-xs text-[var(--text-muted)]">
              秒（新章节自动从此时间点起播）
            </span>
          </div>
        </div>

        {/* Outro skip */}
        <div className="rounded-xl p-3 bg-[var(--bg-app)]/60 border border-[var(--border-subtle)]">
          <div className="flex items-center justify-between">
            <label className="text-xs font-medium text-[var(--text-secondary)]">
              跳过片尾（秒）
            </label>
            <div className="flex items-center gap-1">
              {[0, 10, 15, 20, 30].map((sec) => (
                <button
                  key={sec}
                  type="button"
                  onClick={() => commitCustomSkip(activeRule.introSkipSec, sec)}
                  className={`px-2 py-0.5 rounded text-[11px] tabular-nums transition-colors cursor-pointer ${
                    !book.useGlobalSkip && book.outroSkipSec === sec
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)] font-medium'
                      : 'bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {sec}s
                </button>
              ))}
            </div>
          </div>
          <div className="mt-2.5 flex items-center gap-2">
            <input
              type="number"
              min={0}
              max={600}
              step={1}
              value={book.useGlobalSkip ? settings.globalOutroSkipSec : outroInput}
              onChange={(e) => {
                setOutroInput(e.target.value);
                const val = Number.parseFloat(e.target.value);
                if (Number.isFinite(val) && val >= 0) {
                  commitCustomSkip(book.useGlobalSkip ? settings.globalIntroSkipSec : book.introSkipSec, val);
                }
              }}
              className="w-24 px-2.5 py-1.5 rounded-lg text-sm tabular-nums bg-[var(--bg-surface)] border border-[var(--border-strong)] text-[var(--text-primary)] focus:outline-none focus:border-[var(--accent)]"
            />
            <span className="text-xs text-[var(--text-muted)]">
              秒（剩余时长 ≤ 该值时无缝切下一章）
            </span>
          </div>
        </div>
      </div>

      {/* Footer status & boundary warning */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
        {shortChapterCount > 0 ? (
          <div className="flex items-center gap-1.5 text-[var(--warning)]">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
            <span>
              有 {shortChapterCount} 个章节时长 ≤ 片头+片尾之和，播放时将自动触发边界保护完整播放。
            </span>
          </div>
        ) : (
          <div className="text-[var(--text-muted)]">
            当前生效规则：片头 {activeRule.introSkipSec}s · 片尾 {activeRule.outroSkipSec}s（
            {activeRule.source === 'global'
              ? '全局默认'
              : activeRule.source === 'book'
                ? '单书配置'
                : '未启用'}
            ）
          </div>
        )}

        {!book.useGlobalSkip && (book.introSkipSec > 0 || book.outroSkipSec > 0) && (
          <button
            type="button"
            onClick={() => commitCustomSkip(0, 0)}
            className="flex items-center gap-1 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
          >
            <RotateCcw className="w-3 h-3" />
            <span>清零本书跳过</span>
          </button>
        )}
      </div>
    </div>
  );
}
