import { useMemo } from 'react';
import { Clock, FileAudio, FolderPlus, Pause, Play, Scissors, Search } from 'lucide-react';
import { resolveBookSkipRule } from '@shared/skipEngine';
import { calculateBookProgress, formatDurationHuman } from '@shared/timeCalc';
import { audioController } from '../audio/AudioController';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { BookCover } from './BookCover';

export function LibraryView() {
  const { books, searchQuery, setSearchQuery, selectBook, importFolder, importFiles } =
    useLibraryStore();
  const { bookId: playingBookId, isPlaying, currentTimeSec, playbackRate } = usePlayerStore();
  const { settings } = useSettingsStore();

  const filteredBooks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return books;
    return books.filter(
      (b) => b.title.toLowerCase().includes(q) || b.author.toLowerCase().includes(q)
    );
  }, [books, searchQuery]);

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Top Header */}
      <header className="px-7 pt-6 pb-4 flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] shrink-0">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">我的书库</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            共 {books.length} 本有声书 · 支持直接拖拽文件夹或音频文件到窗口快速导入
          </p>
        </div>

        {books.length > 0 && (
          <div className="relative w-64">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索书名或作者..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg text-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        )}
      </header>

      {/* Content */}
      <div className="flex-1 overflow-y-auto px-7 py-6">
        {books.length === 0 ? (
          <div className="h-full min-h-[380px] flex flex-col items-center justify-center text-center border border-dashed border-[var(--border-strong)] rounded-2xl bg-[var(--bg-surface)]/50 px-6">
            <div className="w-16 h-16 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-4">
              <FolderPlus className="w-8 h-8" />
            </div>
            <h2 className="text-lg font-semibold">开始建立你的本地有声书库</h2>
            <p className="text-sm text-[var(--text-secondary)] max-w-md mt-2 leading-relaxed">
              选择一个有声书文件夹（自动自然排序内部 MP3 / M4B / FLAC / OGG / WAV 音轨）或直接拖入单个音频文件即可收听。
            </p>
            <div className="mt-6 flex items-center gap-3">
              <button
                type="button"
                onClick={() => void importFolder()}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
              >
                <FolderPlus className="w-4 h-4" />
                <span>选择文件夹作为书籍</span>
              </button>
              <button
                type="button"
                onClick={() => void importFiles()}
                className="flex items-center gap-2 px-4 py-2.5 rounded-xl text-sm font-medium bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
              >
                <FileAudio className="w-4 h-4" />
                <span>导入单个音频</span>
              </button>
            </div>
          </div>
        ) : filteredBooks.length === 0 ? (
          <div className="py-20 text-center text-sm text-[var(--text-muted)]">
            没有找到匹配「{searchQuery}」的有声书
          </div>
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-5">
            {filteredBooks.map((book) => {
              const isCurrent = playingBookId === book.id;
              const stats = calculateBookProgress(
                book,
                book.chapters,
                settings,
                isCurrent
                  ? { currentPositionSec: currentTimeSec, playbackRate }
                  : undefined
              );
              const skipRule = resolveBookSkipRule(book, settings);
              const hasSkip = skipRule.introSkipSec > 0 || skipRule.outroSkipSec > 0;
              const effectiveRate = isCurrent ? playbackRate : book.playbackRate;

              return (
                <div
                  key={book.id}
                  onClick={() => selectBook(book.id)}
                  className={`group rounded-2xl p-3 bg-[var(--bg-surface)] border transition-all cursor-pointer hover:bg-[var(--bg-surface-hover)] ${
                    isCurrent
                      ? 'border-[var(--accent)]/60 shadow-sm'
                      : 'border-[var(--border-subtle)] hover:border-[var(--border-strong)]'
                  }`}
                >
                  <div className="relative">
                    <BookCover
                      title={book.title}
                      author={book.author}
                      coverPath={book.coverPath}
                      size="md"
                    />
                    {hasSkip && (
                      <div
                        title={`片头跳过 ${skipRule.introSkipSec}s / 片尾跳过 ${skipRule.outroSkipSec}s`}
                        className="absolute top-2 left-2 px-2 py-0.5 rounded-md text-[10px] font-medium bg-black/65 text-white backdrop-blur-xs flex items-center gap-1 border border-white/10"
                      >
                        <Scissors className="w-2.5 h-2.5 text-[var(--accent)]" />
                        <span>
                          {skipRule.introSkipSec}s / {skipRule.outroSkipSec}s
                        </span>
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        void audioController.playBook(book.id);
                      }}
                      title={isCurrent && isPlaying ? '暂停' : '播放 / 续播'}
                      className={`absolute bottom-2.5 right-2.5 w-10 h-10 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] flex items-center justify-center shadow-lg transition-all cursor-pointer ${
                        isCurrent && isPlaying
                          ? 'opacity-100 scale-100'
                          : 'opacity-0 translate-y-1 group-hover:opacity-100 group-hover:translate-y-0'
                      }`}
                    >
                      {isCurrent && isPlaying ? (
                        <Pause className="w-4.5 h-4.5 fill-current" />
                      ) : (
                        <Play className="w-4.5 h-4.5 fill-current ml-0.5" />
                      )}
                    </button>
                  </div>

                  <div className="mt-3">
                    <div className="text-sm font-semibold truncate text-[var(--text-primary)]">
                      {book.title}
                    </div>
                    <div className="text-xs text-[var(--text-muted)] truncate mt-0.5">
                      {book.author}
                    </div>

                    {/* Progress bar */}
                    <div className="mt-3 h-1.5 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                        style={{ width: `${Math.max(stats.progressPercent, stats.progressPercent > 0 ? 2 : 0)}%` }}
                      />
                    </div>

                    <div className="mt-2 flex items-center justify-between text-[11px] text-[var(--text-muted)] tabular-nums">
                      <span>{Math.round(stats.progressPercent)}%</span>
                      <span className="flex items-center gap-1 truncate">
                        <Clock className="w-3 h-3 shrink-0" />
                        <span>
                          剩 {formatDurationHuman(stats.remainingRealSec)}
                          {effectiveRate !== 1 ? ` (${effectiveRate.toFixed(1)}x)` : ''}
                        </span>
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
