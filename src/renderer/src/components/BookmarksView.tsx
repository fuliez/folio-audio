import { useMemo, useState } from 'react';
import { Bookmark as BookmarkIcon, Check, Pencil, Play, Search, Trash2, X } from 'lucide-react';
import { formatTime } from '@shared/timeCalc';
import type { Bookmark, BookWithChapters, Chapter } from '@shared/types';
import { audioController } from '../audio/AudioController';
import { useLibraryStore } from '../store/useLibraryStore';
import { BookCover } from './BookCover';

interface EnrichedBookmark {
  bookmark: Bookmark;
  book: BookWithChapters;
  chapter: Chapter | null;
}

export function BookmarksView() {
  const { books, selectBook, updateBookmark, deleteBookmark } = useLibraryStore();
  const [query, setQuery] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [draftNote, setDraftNote] = useState('');

  const allItems = useMemo<EnrichedBookmark[]>(() => {
    const list: EnrichedBookmark[] = [];
    for (const book of books) {
      const chapterMap = new Map(book.chapters.map((c) => [c.id, c]));
      for (const bookmark of book.bookmarks) {
        list.push({
          bookmark,
          book,
          chapter: chapterMap.get(bookmark.chapterId) ?? null
        });
      }
    }
    list.sort((a, b) => b.bookmark.createdAt - a.bookmark.createdAt);
    return list;
  }, [books]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return allItems;
    return allItems.filter(
      (item) =>
        item.bookmark.note.toLowerCase().includes(q) ||
        item.book.title.toLowerCase().includes(q) ||
        (item.chapter?.title.toLowerCase().includes(q) ?? false)
    );
  }, [allItems, query]);

  const startEdit = (bm: Bookmark) => {
    setEditingId(bm.id);
    setDraftNote(bm.note);
  };

  const commitEdit = async (id: string) => {
    await updateBookmark(id, draftNote);
    setEditingId(null);
  };

  return (
    <div className="h-full flex flex-col overflow-hidden">
      <header className="px-7 pt-6 pb-4 flex items-center justify-between gap-4 border-b border-[var(--border-subtle)] shrink-0">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">全部书签与笔记</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            共 {allItems.length} 条书签 · 点击任意条目即可精准跳转至对应章节与时间点
          </p>
        </div>

        {allItems.length > 0 && (
          <div className="relative w-64">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索书签备注、书名或章节..."
              className="w-full pl-9 pr-3 py-1.5 rounded-lg text-sm bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--accent)]"
            />
          </div>
        )}
      </header>

      <div className="flex-1 overflow-y-auto px-7 py-6">
        {allItems.length === 0 ? (
          <div className="h-full min-h-[320px] flex flex-col items-center justify-center text-center border border-dashed border-[var(--border-strong)] rounded-2xl bg-[var(--bg-surface)]/40 px-6">
            <div className="w-14 h-14 rounded-2xl bg-[var(--accent-soft)] text-[var(--accent)] flex items-center justify-center mb-4">
              <BookmarkIcon className="w-7 h-7" />
            </div>
            <h2 className="text-base font-semibold">还没有保存任何书签</h2>
            <p className="text-xs text-[var(--text-secondary)] max-w-sm mt-2 leading-relaxed">
              播放任意有声书时，点击底部播放栏的书签按钮或按下快捷键 <kbd className="px-1.5 py-0.5 rounded bg-[var(--bg-elevated)] font-mono">B</kbd>，即可记录当前进度与想法笔记。
            </p>
          </div>
        ) : filtered.length === 0 ? (
          <div className="py-16 text-center text-sm text-[var(--text-muted)]">
            没有找到匹配「{query}」的书签
          </div>
        ) : (
          <div className="max-w-3xl space-y-3">
            {filtered.map(({ bookmark, book, chapter }) => {
              const isEditing = editingId === bookmark.id;
              return (
                <div
                  key={bookmark.id}
                  className="p-4 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition-colors flex items-start gap-4"
                >
                  <button
                    type="button"
                    onClick={() => selectBook(book.id)}
                    className="cursor-pointer shrink-0"
                  >
                    <BookCover title={book.title} coverPath={book.coverPath} size="sm" />
                  </button>

                  <div className="flex-1 min-w-0">
                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          selectBook(book.id);
                          if (chapter) {
                            void audioController.playChapter(
                              book.id,
                              chapter.id,
                              bookmark.positionSec
                            );
                          }
                        }}
                        className="flex items-center gap-2 min-w-0 text-left group cursor-pointer"
                      >
                        <span className="text-sm font-semibold truncate group-hover:text-[var(--accent)] transition-colors">
                          {book.title}
                        </span>
                        <span className="px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums bg-[var(--accent-soft)] text-[var(--accent)] shrink-0">
                          {formatTime(bookmark.positionSec)}
                        </span>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {chapter && (
                          <button
                            type="button"
                            onClick={() => {
                              selectBook(book.id);
                              void audioController.playChapter(
                                book.id,
                                chapter.id,
                                bookmark.positionSec
                              );
                            }}
                            title="跳转到此书签播放"
                            className="p-1.5 rounded-lg text-[var(--accent)] hover:bg-[var(--accent-soft)] transition-colors cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5 fill-current" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => startEdit(bookmark)}
                          title="编辑备注"
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => void deleteBookmark(book.id, bookmark.id)}
                          title="删除书签"
                          className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="text-xs text-[var(--text-muted)] mt-0.5 truncate">
                      {chapter ? `第 ${chapter.chapterIndex + 1} 节 · ${chapter.title}` : '未知章节'}
                    </div>

                    {isEditing ? (
                      <div className="mt-2.5 flex items-center gap-2">
                        <input
                          type="text"
                          value={draftNote}
                          onChange={(e) => setDraftNote(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.nativeEvent.isComposing) {
                              void commitEdit(bookmark.id);
                            }
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-[var(--bg-app)] border border-[var(--accent)] focus:outline-none"
                          placeholder="输入书签备注..."
                        />
                        <button
                          type="button"
                          onClick={() => void commitEdit(bookmark.id)}
                          className="p-1.5 rounded-lg bg-[var(--accent)] text-[var(--accent-foreground)] cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1.5 rounded-lg bg-[var(--bg-elevated)] text-[var(--text-secondary)] cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ) : (
                      <div className="mt-2 text-xs text-[var(--text-secondary)] leading-relaxed">
                        {bookmark.note || (
                          <span className="italic text-[var(--text-muted)]">无备注</span>
                        )}
                      </div>
                    )}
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
