import { useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Bookmark as BookmarkIcon,
  BookmarkPlus,
  Check,
  Clock,
  Eye,
  EyeOff,
  Flag,
  FolderOpen,
  ListMusic,
  Pause,
  Pencil,
  Play,
  Trash2,
  X
} from 'lucide-react';
import { computeEffectiveChapterBounds, resolveBookSkipRule } from '@shared/skipEngine';
import { calculateBookProgress, formatDurationHuman, formatTime } from '@shared/timeCalc';
import type { Bookmark, BookWithChapters } from '@shared/types';
import { audioController } from '../audio/AudioController';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { BookCover } from './BookCover';
import { BookSkipPanel } from './BookSkipPanel';

interface BookDetailViewProps {
  book: BookWithChapters;
}

export function BookDetailView({ book }: BookDetailViewProps) {
  const {
    selectBook,
    removeBook,
    updateBookMetadata,
    setChapterSkipped,
    setMainStartChapter,
    createBookmark,
    updateBookmark,
    deleteBookmark
  } = useLibraryStore();
  const {
    bookId: playingBookId,
    chapterId: playingChapterId,
    isPlaying,
    currentTimeSec,
    playbackRate
  } = usePlayerStore();
  const { settings } = useSettingsStore();

  const [activeTab, setActiveTab] = useState<'chapters' | 'bookmarks'>('chapters');
  const [hideSkipped, setHideSkipped] = useState(false);

  const [editingMeta, setEditingMeta] = useState(false);
  const [titleDraft, setTitleDraft] = useState(book.title);
  const [authorDraft, setAuthorDraft] = useState(book.author);

  const [newBookmarkNote, setNewBookmarkNote] = useState('');
  const [editingBookmarkId, setEditingBookmarkId] = useState<string | null>(null);
  const [bookmarkNoteDraft, setBookmarkNoteDraft] = useState('');

  const isCurrentBook = playingBookId === book.id;
  const effectiveRate = isCurrentBook ? playbackRate : book.playbackRate;
  const stats = calculateBookProgress(
    book,
    book.chapters,
    settings,
    isCurrentBook ? { currentPositionSec: currentTimeSec, playbackRate } : undefined
  );
  const skipRule = resolveBookSkipRule(book, settings);

  const skippedCount = book.chapters.filter((ch) => ch.isSkipped).length;
  const visibleChapters = hideSkipped
    ? book.chapters.filter((ch) => !ch.isSkipped)
    : book.chapters;

  const chapterMap = new Map(book.chapters.map((ch) => [ch.id, ch]));

  const startEdit = () => {
    setTitleDraft(book.title);
    setAuthorDraft(book.author);
    setEditingMeta(true);
  };

  const saveEdit = async () => {
    await updateBookMetadata(book.id, { title: titleDraft, author: authorDraft });
    setEditingMeta(false);
  };

  const handleRemove = async () => {
    const confirmed = window.confirm(
      `确定要将《${book.title}》从书库中移除吗？（仅删除书库记录和进度，不会删除本地音频文件）`
    );
    if (!confirmed) return;
    audioController.stopIfBookRemoved(book.id);
    await removeBook(book.id);
  };

  const handleQuickAddBookmark = async () => {
    const targetChapterId = isCurrentBook
      ? playingChapterId
      : book.currentChapterId ?? book.chapters[0]?.id;
    if (!targetChapterId) return;
    const targetPos = isCurrentBook ? currentTimeSec : book.currentPositionSec;

    await createBookmark({
      bookId: book.id,
      chapterId: targetChapterId,
      positionSec: targetPos,
      note: newBookmarkNote
    });
    setNewBookmarkNote('');
  };

  const startEditBookmark = (bm: Bookmark) => {
    setEditingBookmarkId(bm.id);
    setBookmarkNoteDraft(bm.note);
  };

  const commitEditBookmark = async (id: string) => {
    await updateBookmark(id, bookmarkNoteDraft);
    setEditingBookmarkId(null);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      {/* Top breadcrumb bar */}
      <div className="px-7 py-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
        <button
          type="button"
          onClick={() => selectBook(null)}
          className="flex items-center gap-1.5 text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>返回书库</span>
        </button>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void window.folioApi.revealInExplorer(book.sourcePath)}
            title="在资源管理器中定位文件"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
          >
            <FolderOpen className="w-3.5 h-3.5" />
            <span>本地位置</span>
          </button>
          <button
            type="button"
            onClick={() => void handleRemove()}
            title="从书库移除"
            className="flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
          >
            <Trash2 className="w-3.5 h-3.5" />
            <span>移除书库</span>
          </button>
        </div>
      </div>

      {/* Scrollable Body */}
      <div className="flex-1 overflow-y-auto">
        {/* Ambient Hero Section */}
        <div className="hero-ambient px-7 pt-6 pb-5 border-b border-[var(--border-subtle)]">
          <div className="flex flex-col sm:flex-row gap-6 items-start">
            <BookCover
              title={book.title}
              author={book.author}
              coverPath={book.coverPath}
              size="lg"
              className="shadow-xl"
            />

            <div className="flex-1 min-w-0">
              {editingMeta ? (
                <div className="space-y-2.5 max-w-md">
                  <input
                    type="text"
                    value={titleDraft}
                    onChange={(e) => setTitleDraft(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg text-base font-semibold bg-[var(--bg-surface)] border border-[var(--accent)] focus:outline-none"
                    placeholder="书名"
                  />
                  <input
                    type="text"
                    value={authorDraft}
                    onChange={(e) => setAuthorDraft(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg text-sm bg-[var(--bg-surface)] border border-[var(--border-strong)] focus:outline-none focus:border-[var(--accent)]"
                    placeholder="作者"
                  />
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void saveEdit()}
                      className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-foreground)] cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>保存</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingMeta(false)}
                      className="flex items-center gap-1 px-3 py-1 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>取消</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-2">
                    <h1 className="text-2xl font-bold tracking-tight truncate">{book.title}</h1>
                    <button
                      type="button"
                      onClick={startEdit}
                      title="编辑书名与作者"
                      className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="text-sm text-[var(--text-secondary)] mt-1">{book.author}</div>
                </div>
              )}

              {/* Stats Pills */}
              <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[var(--text-secondary)] tabular-nums">
                <span>
                  正文 {stats.activeChapterCount} / 共 {book.chapters.length} 节
                </span>
                <span>正文时长 {formatDurationHuman(stats.totalEffectiveAudioSec)}</span>
                <span className="flex items-center gap-1 text-[var(--accent)] font-medium">
                  <Clock className="w-3.5 h-3.5" />
                  <span>
                    按 {effectiveRate.toFixed(1)}x 剩余 {formatDurationHuman(stats.remainingRealSec)}
                  </span>
                </span>
                <span>已完成 {Math.round(stats.progressPercent)}%</span>
              </div>

              {/* Progress bar */}
              <div className="mt-3 max-w-lg h-2 rounded-full bg-[var(--bg-elevated)] overflow-hidden">
                <div
                  className="h-full rounded-full bg-[var(--accent)] transition-all duration-300"
                  style={{ width: `${stats.progressPercent}%` }}
                />
              </div>

              {/* Play Action */}
              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => void audioController.playBook(book.id)}
                  className="flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm font-semibold bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] transition-colors shadow-sm cursor-pointer"
                >
                  {isCurrentBook && isPlaying ? (
                    <>
                      <Pause className="w-4 h-4 fill-current" />
                      <span>暂停播放</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4 fill-current" />
                      <span>{stats.progressPercent > 0 ? '继续收听' : '开始收听'}</span>
                    </>
                  )}
                </button>

                {book.mainStartChapterIndex > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      const mainCh = book.chapters[book.mainStartChapterIndex];
                      if (mainCh) void audioController.playChapter(book.id, mainCh.id);
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl text-xs font-medium bg-[var(--bg-surface)] border border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)] transition-colors cursor-pointer"
                  >
                    <Flag className="w-3.5 h-3.5 text-[var(--accent)]" />
                    <span>从正文第 {book.mainStartChapterIndex + 1} 节起播</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        <div className="px-7 py-6 space-y-6">
          {/* Single-book Intro/Outro Skip Config */}
          <BookSkipPanel book={book} />

          {/* Segmented Tabs: Chapters vs Bookmarks */}
          <section>
            <div className="flex flex-wrap items-center justify-between gap-3 mb-3.5">
              <div className="inline-flex items-center p-1 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]">
                <button
                  type="button"
                  onClick={() => setActiveTab('chapters')}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'chapters'
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ListMusic className="w-3.5 h-3.5" />
                  <span>章节列表 ({book.chapters.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('bookmarks')}
                  className={`flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    activeTab === 'bookmarks'
                      ? 'bg-[var(--accent)] text-[var(--accent-foreground)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <BookmarkIcon className="w-3.5 h-3.5" />
                  <span>书签笔记 ({book.bookmarks.length})</span>
                </button>
              </div>

              {activeTab === 'chapters' && skippedCount > 0 && (
                <button
                  type="button"
                  onClick={() => setHideSkipped((v) => !v)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:border-[var(--border-strong)] transition-colors cursor-pointer"
                >
                  {hideSkipped ? (
                    <>
                      <Eye className="w-3.5 h-3.5" />
                      <span>显示已跳过的 {skippedCount} 节</span>
                    </>
                  ) : (
                    <>
                      <EyeOff className="w-3.5 h-3.5" />
                      <span>隐藏已跳过的 {skippedCount} 节</span>
                    </>
                  )}
                </button>
              )}
            </div>

            {activeTab === 'chapters' ? (
              <div className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
                {visibleChapters.length === 0 ? (
                  <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                    当前筛选下暂无可见章节，点击右上角可恢复显示已跳过章节。
                  </div>
                ) : (
                  visibleChapters.map((chapter) => {
                    const isPlayingThis = isCurrentBook && playingChapterId === chapter.id;
                    const isSavedCurrent = !isCurrentBook && book.currentChapterId === chapter.id;
                    const isMainStart =
                      book.mainStartChapterIndex > 0 &&
                      chapter.chapterIndex === book.mainStartChapterIndex;
                    const bounds = computeEffectiveChapterBounds(chapter.durationSec, skipRule);

                    return (
                      <div
                        key={chapter.id}
                        onClick={() => void audioController.playChapter(book.id, chapter.id)}
                        className={`group px-4 py-3 flex items-center justify-between gap-3 transition-colors cursor-pointer ${
                          isPlayingThis
                            ? 'bg-[var(--accent-soft)]'
                            : chapter.isSkipped
                              ? 'bg-[var(--bg-app)]/35 opacity-65 hover:opacity-95'
                              : 'hover:bg-[var(--bg-surface-hover)]'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className={`w-7 text-right text-xs tabular-nums shrink-0 ${
                              isPlayingThis
                                ? 'text-[var(--accent)] font-semibold'
                                : 'text-[var(--text-muted)]'
                            }`}
                          >
                            {chapter.chapterIndex + 1}
                          </span>

                          <div className="min-w-0">
                            <div
                              className={`text-sm truncate flex items-center gap-2 ${
                                isPlayingThis
                                  ? 'text-[var(--accent)] font-medium'
                                  : chapter.isSkipped
                                    ? 'text-[var(--text-muted)] line-through'
                                    : 'text-[var(--text-primary)]'
                              }`}
                            >
                              <span className="truncate">{chapter.title}</span>
                              {isPlayingThis && isPlaying && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent)] text-[var(--accent-foreground)] font-medium shrink-0 no-underline">
                                  播放中
                                </span>
                              )}
                              {isMainStart && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--accent-soft)] text-[var(--accent)] font-medium shrink-0">
                                  正文起点
                                </span>
                              )}
                              {chapter.isSkipped && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-muted)] shrink-0">
                                  已跳过
                                </span>
                              )}
                              {isSavedCurrent && book.currentPositionSec > 0 && !chapter.isSkipped && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] text-[var(--text-secondary)] shrink-0 tabular-nums">
                                  上次听到 {formatTime(book.currentPositionSec)}
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {/* Row actions: Set Main Start + Skip/Restore */}
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="flex items-center gap-1 opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity"
                          >
                            <button
                              type="button"
                              onClick={() => void setMainStartChapter(book.id, chapter.chapterIndex)}
                              title={
                                isMainStart
                                  ? '当前已是正文起始章节'
                                  : '设为正文起始章节（自动跳过其前方预告/序言）'
                              }
                              className={`flex items-center gap-1 px-2 py-1 rounded-md text-[11px] transition-colors cursor-pointer ${
                                isMainStart
                                  ? 'bg-[var(--accent-soft)] text-[var(--accent)]'
                                  : 'bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                              }`}
                            >
                              <Flag className="w-3 h-3" />
                              <span className="hidden xl:inline">设为正文起点</span>
                            </button>

                            <button
                              type="button"
                              onClick={() => void setChapterSkipped(chapter.id, !chapter.isSkipped)}
                              title={chapter.isSkipped ? '恢复正常播放' : '标记为跳过（非正文）'}
                              className="flex items-center gap-1 px-2 py-1 rounded-md text-[11px] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition-colors cursor-pointer"
                            >
                              {chapter.isSkipped ? (
                                <>
                                  <Eye className="w-3 h-3" />
                                  <span className="hidden xl:inline">恢复</span>
                                </>
                              ) : (
                                <>
                                  <EyeOff className="w-3 h-3" />
                                  <span className="hidden xl:inline">跳过</span>
                                </>
                              )}
                            </button>
                          </div>

                          {!chapter.isSkipped &&
                            bounds.bypassed &&
                            bounds.bypassReason === 'chapter_too_short' && (
                              <span
                                title="章节时长 ≤ 片头+片尾跳过总和，已自动忽略跳过并完整播放"
                                className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] bg-[var(--warning-soft)] text-[var(--warning)]"
                              >
                                <AlertTriangle className="w-3 h-3" />
                                <span>边界保护</span>
                              </span>
                            )}

                          <span className="w-14 text-right text-xs text-[var(--text-muted)] tabular-nums">
                            {formatTime(chapter.durationSec)}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            ) : (
              /* Bookmarks Tab */
              <div className="space-y-3">
                {/* Inline Quick Add Bookmark */}
                <div className="p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center gap-2.5">
                  <BookmarkPlus className="w-4 h-4 text-[var(--accent)] shrink-0" />
                  <input
                    type="text"
                    value={newBookmarkNote}
                    onChange={(e) => setNewBookmarkNote(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                        void handleQuickAddBookmark();
                      }
                    }}
                    placeholder={`在当前进度（${formatTime(
                      isCurrentBook ? currentTimeSec : book.currentPositionSec
                    )}）记录一条书签备注...`}
                    className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => void handleQuickAddBookmark()}
                    className="px-3 py-1.5 rounded-lg text-xs font-medium bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer shrink-0"
                  >
                    添加书签
                  </button>
                </div>

                {book.bookmarks.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-[var(--border-strong)] py-12 text-center text-xs text-[var(--text-muted)]">
                    本书还没有书签，可在上方快速添加，或播放时按快捷键 <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] font-mono">B</kbd> 记录。
                  </div>
                ) : (
                  <div className="rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] divide-y divide-[var(--border-subtle)]">
                    {book.bookmarks.map((bm) => {
                      const ch = chapterMap.get(bm.chapterId);
                      const isEditing = editingBookmarkId === bm.id;

                      return (
                        <div
                          key={bm.id}
                          className="px-4 py-3.5 flex items-start justify-between gap-4 hover:bg-[var(--bg-surface-hover)] transition-colors"
                        >
                          <div className="min-w-0 flex-1">
                            <button
                              type="button"
                              onClick={() => {
                                if (ch) {
                                  void audioController.playChapter(book.id, ch.id, bm.positionSec);
                                }
                              }}
                              className="flex items-center gap-2 text-left group cursor-pointer"
                            >
                              <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums bg-[var(--accent-soft)] text-[var(--accent)]">
                                {formatTime(bm.positionSec)}
                              </span>
                              <span className="text-xs font-medium text-[var(--text-secondary)] group-hover:text-[var(--accent)] truncate">
                                {ch ? `第 ${ch.chapterIndex + 1} 节 · ${ch.title}` : '未知章节'}
                              </span>
                            </button>

                            {isEditing ? (
                              <div className="mt-2 flex items-center gap-2">
                                <input
                                  type="text"
                                  value={bookmarkNoteDraft}
                                  onChange={(e) => setBookmarkNoteDraft(e.target.value)}
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                                      void commitEditBookmark(bm.id);
                                    }
                                    if (e.key === 'Escape') setEditingBookmarkId(null);
                                  }}
                                  autoFocus
                                  className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-[var(--bg-app)] border border-[var(--accent)] focus:outline-none"
                                />
                                <button
                                  type="button"
                                  onClick={() => void commitEditBookmark(bm.id)}
                                  className="p-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] cursor-pointer"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingBookmarkId(null)}
                                  className="p-1.5 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <div className="mt-1.5 text-xs text-[var(--text-primary)] leading-relaxed">
                                {bm.note || (
                                  <span className="italic text-[var(--text-muted)]">无备注</span>
                                )}
                              </div>
                            )}
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            {ch && (
                              <button
                                type="button"
                                onClick={() =>
                                  void audioController.playChapter(book.id, ch.id, bm.positionSec)
                                }
                                title="跳转到此书签播放"
                                className="p-1.5 rounded-lg text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                              >
                                <Play className="w-3.5 h-3.5 fill-current" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => startEditBookmark(bm)}
                              title="编辑备注"
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-elevated)] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteBookmark(book.id, bm.id)}
                              title="删除书签"
                              className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
