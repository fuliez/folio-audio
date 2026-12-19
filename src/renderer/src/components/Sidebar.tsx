import {
  BookHeadphones,
  Bookmark,
  FileAudio,
  FolderPlus,
  Library,
  Settings,
  Volume2
} from 'lucide-react';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { BookCover } from './BookCover';
import { ThemePickerPopover } from './ThemePickerPopover';

export function Sidebar() {
  const {
    books,
    selectedBookId,
    activeNav,
    importing,
    setActiveNav,
    selectBook,
    importFolder,
    importFiles
  } = useLibraryStore();
  const { bookId: playingBookId, isPlaying } = usePlayerStore();

  const recentBooks = books.slice(0, 8);
  const totalBookmarks = books.reduce((sum, b) => sum + b.bookmarks.length, 0);

  return (
    <aside className="w-60 shrink-0 h-full flex flex-col bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)]">
      {/* Brand + Quick Theme Switcher */}
      <div className="px-4 pt-5 pb-4 flex items-center justify-between">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[var(--accent)] text-[var(--accent-foreground)] flex items-center justify-center shadow-sm">
            <BookHeadphones className="w-4.5 h-4.5" />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-tight leading-none">FolioAudio</div>
            <div className="text-[11px] text-[var(--text-muted)] mt-1 leading-none">
              声阅 · 本地有声书
            </div>
          </div>
        </div>
        <ThemePickerPopover />
      </div>

      {/* Primary Import Actions */}
      <div className="px-3 pb-3 grid grid-cols-2 gap-2">
        <button
          type="button"
          disabled={importing}
          onClick={() => void importFolder()}
          className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] disabled:opacity-60 transition-colors cursor-pointer shadow-xs"
        >
          <FolderPlus className="w-3.5 h-3.5" />
          <span>导入文件夹</span>
        </button>
        <button
          type="button"
          disabled={importing}
          onClick={() => void importFiles()}
          className="flex items-center justify-center gap-1.5 px-2.5 py-2 rounded-xl text-xs font-medium bg-[var(--bg-surface)] text-[var(--text-primary)] border border-[var(--border-subtle)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <FileAudio className="w-3.5 h-3.5" />
          <span>导入单文件</span>
        </button>
      </div>

      {/* Main Navigation */}
      <nav className="px-2 space-y-0.5">
        <button
          type="button"
          onClick={() => setActiveNav('library')}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors cursor-pointer ${
            activeNav === 'library'
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Library className="w-4 h-4" />
            <span>我的书库</span>
          </span>
          <span className="text-xs tabular-nums opacity-75">{books.length}</span>
        </button>

        {playingBookId && (
          <button
            type="button"
            onClick={() => selectBook(playingBookId)}
            className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors cursor-pointer ${
              activeNav === 'detail' && selectedBookId === playingBookId
                ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="flex items-center gap-2.5">
              <Volume2 className={`w-4 h-4 ${isPlaying ? 'text-[var(--accent)]' : ''}`} />
              <span>正在收听</span>
            </span>
            {isPlaying && (
              <span className="w-2 h-2 rounded-full bg-[var(--accent)] animate-pulse" />
            )}
          </button>
        )}

        <button
          type="button"
          onClick={() => setActiveNav('bookmarks')}
          className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-sm transition-colors cursor-pointer ${
            activeNav === 'bookmarks'
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <span className="flex items-center gap-2.5">
            <Bookmark className="w-4 h-4" />
            <span>全部书签</span>
          </span>
          {totalBookmarks > 0 && (
            <span className="text-xs tabular-nums opacity-75">{totalBookmarks}</span>
          )}
        </button>

        <button
          type="button"
          onClick={() => setActiveNav('settings')}
          className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition-colors cursor-pointer ${
            activeNav === 'settings'
              ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
          }`}
        >
          <Settings className="w-4 h-4" />
          <span>外观与设置</span>
        </button>
      </nav>

      {/* Quick Book List */}
      <div className="mt-5 px-4 pb-2 text-[11px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
        最近书架
      </div>
      <div className="flex-1 overflow-y-auto px-2 pb-3 space-y-1">
        {recentBooks.length === 0 ? (
          <div className="px-3 py-4 text-xs text-[var(--text-muted)] leading-relaxed">
            暂无有声书，点击上方按钮或直接拖拽文件夹到窗口导入。
          </div>
        ) : (
          recentBooks.map((book) => {
            const isSelected = activeNav === 'detail' && selectedBookId === book.id;
            const isActivePlaying = playingBookId === book.id;
            return (
              <button
                key={book.id}
                type="button"
                onClick={() => selectBook(book.id)}
                className={`w-full flex items-center gap-2.5 p-2 rounded-xl text-left transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                <BookCover title={book.title} coverPath={book.coverPath} size="xs" />
                <div className="min-w-0 flex-1">
                  <div className="text-xs font-medium truncate text-[var(--text-primary)] flex items-center gap-1.5">
                    <span className="truncate">{book.title}</span>
                    {isActivePlaying && isPlaying && (
                      <span className="w-1.5 h-1.5 rounded-full bg-[var(--accent)] shrink-0" />
                    )}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                    {book.author} · {book.chapters.length} 章
                  </div>
                </div>
              </button>
            );
          })
        )}
      </div>
    </aside>
  );
}
