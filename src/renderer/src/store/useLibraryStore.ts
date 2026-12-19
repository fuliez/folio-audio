import { create } from 'zustand';
import type {
  Bookmark,
  BookSkipPatch,
  BookWithChapters,
  CreateBookmarkInput,
  ImportResult
} from '@shared/types';

export type NavSection = 'library' | 'detail' | 'bookmarks' | 'settings';

interface LibraryState {
  books: BookWithChapters[];
  selectedBookId: string | null;
  activeNav: NavSection;
  loading: boolean;
  importing: boolean;
  searchQuery: string;
  toast: { id: number; text: string; tone?: 'info' | 'success' | 'error' } | null;

  loadLibrary: () => Promise<void>;
  selectBook: (bookId: string | null) => void;
  setActiveNav: (nav: NavSection) => void;
  setSearchQuery: (query: string) => void;
  showToast: (text: string, tone?: 'info' | 'success' | 'error') => void;
  clearToast: () => void;

  importFolder: () => Promise<ImportResult>;
  importFiles: () => Promise<ImportResult>;
  importPaths: (paths: string[]) => Promise<ImportResult>;
  removeBook: (bookId: string) => Promise<void>;
  updateBookMetadata: (
    bookId: string,
    patch: { title?: string; author?: string }
  ) => Promise<BookWithChapters | null>;
  updateBookSkipConfig: (
    bookId: string,
    patch: BookSkipPatch
  ) => Promise<BookWithChapters | null>;
  setChapterSkipped: (chapterId: string, isSkipped: boolean) => Promise<BookWithChapters | null>;
  setMainStartChapter: (bookId: string, chapterIndex: number) => Promise<BookWithChapters | null>;

  createBookmark: (input: CreateBookmarkInput) => Promise<Bookmark>;
  updateBookmark: (bookmarkId: string, note: string) => Promise<Bookmark | null>;
  deleteBookmark: (bookId: string, bookmarkId: string) => Promise<void>;

  syncBookProgressLocal: (
    bookId: string,
    chapterId: string,
    positionSec: number,
    playbackRate?: number
  ) => void;
  updateChapterDurationLocal: (bookId: string, chapterId: string, durationSec: number) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

function summarizeImportResult(res: ImportResult): {
  text: string;
  tone: 'info' | 'success' | 'error';
} | null {
  if (res.imported.length > 0) {
    const names = res.imported.map((b) => `《${b.title}》`).join('、');
    const extra =
      res.skipped.length > 0 ? `（另有 ${res.skipped.length} 项已在书库中跳过）` : '';
    return { text: `已导入 ${names}${extra}`, tone: 'success' };
  }
  if (res.skipped.length > 0 && res.errors.length === 0) {
    return { text: '所选有声书已在书库中，无需重复导入', tone: 'info' };
  }
  if (res.errors.length > 0) {
    return { text: res.errors[0].message || '导入失败', tone: 'error' };
  }
  return null;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  books: [],
  selectedBookId: null,
  activeNav: 'library',
  loading: false,
  importing: false,
  searchQuery: '',
  toast: null,

  loadLibrary: async () => {
    set({ loading: true });
    try {
      const books = await window.folioApi.getLibrary();
      set({ books, loading: false });
    } catch {
      set({ loading: false });
    }
  },

  selectBook: (bookId) => {
    if (bookId) {
      set({ selectedBookId: bookId, activeNav: 'detail' });
    } else {
      set({ selectedBookId: null, activeNav: 'library' });
    }
  },

  setActiveNav: (nav) => set({ activeNav: nav }),

  setSearchQuery: (query) => set({ searchQuery: query }),

  showToast: (text, tone = 'info') => {
    if (toastTimer) clearTimeout(toastTimer);
    const id = Date.now();
    set({ toast: { id, text, tone } });
    toastTimer = setTimeout(() => {
      if (get().toast?.id === id) {
        set({ toast: null });
      }
    }, 3600);
  },

  clearToast: () => set({ toast: null }),

  importFolder: async () => {
    set({ importing: true });
    try {
      const res = await window.folioApi.importFolderDialog();
      if (res.imported.length > 0) {
        await get().loadLibrary();
      }
      const summary = summarizeImportResult(res);
      if (summary) get().showToast(summary.text, summary.tone);
      return res;
    } finally {
      set({ importing: false });
    }
  },

  importFiles: async () => {
    set({ importing: true });
    try {
      const res = await window.folioApi.importFilesDialog();
      if (res.imported.length > 0) {
        await get().loadLibrary();
      }
      const summary = summarizeImportResult(res);
      if (summary) get().showToast(summary.text, summary.tone);
      return res;
    } finally {
      set({ importing: false });
    }
  },

  importPaths: async (paths) => {
    set({ importing: true });
    try {
      const res = await window.folioApi.importPaths(paths);
      if (res.imported.length > 0) {
        await get().loadLibrary();
      }
      const summary = summarizeImportResult(res);
      if (summary) get().showToast(summary.text, summary.tone);
      return res;
    } finally {
      set({ importing: false });
    }
  },

  removeBook: async (bookId) => {
    await window.folioApi.removeBook(bookId);
    const remaining = get().books.filter((b) => b.id !== bookId);
    const selectedBookId = get().selectedBookId === bookId ? null : get().selectedBookId;
    set({
      books: remaining,
      selectedBookId,
      activeNav: selectedBookId ? get().activeNav : 'library'
    });
    get().showToast('已从书库移除（不会删除本地原文件）', 'info');
  },

  updateBookMetadata: async (bookId, patch) => {
    const updated = await window.folioApi.updateBookMetadata(bookId, patch);
    if (updated) {
      set({
        books: get().books.map((b) => (b.id === bookId ? updated : b))
      });
    }
    return updated;
  },

  updateBookSkipConfig: async (bookId, patch) => {
    const updated = await window.folioApi.updateBookSkipConfig(bookId, patch);
    if (updated) {
      set({
        books: get().books.map((b) => (b.id === bookId ? updated : b))
      });
    }
    return updated;
  },

  setChapterSkipped: async (chapterId, isSkipped) => {
    const updated = await window.folioApi.setChapterSkipped(chapterId, isSkipped);
    if (updated) {
      set({
        books: get().books.map((b) => (b.id === updated.id ? updated : b))
      });
      get().showToast(isSkipped ? '已标记该章节为跳过/隐藏' : '已恢复该章节正常播放', 'info');
    }
    return updated;
  },

  setMainStartChapter: async (bookId, chapterIndex) => {
    const updated = await window.folioApi.setMainStartChapter(bookId, chapterIndex);
    if (updated) {
      set({
        books: get().books.map((b) => (b.id === bookId ? updated : b))
      });
      get().showToast(
        chapterIndex > 0
          ? `已将第 ${chapterIndex + 1} 节设为正文起点，前方 ${chapterIndex} 节非正文已标记跳过`
          : '已恢复第 1 节为正文起点',
        'success'
      );
    }
    return updated;
  },

  createBookmark: async (input) => {
    const created = await window.folioApi.createBookmark(input);
    set({
      books: get().books.map((book) =>
        book.id === input.bookId
          ? { ...book, bookmarks: [created, ...book.bookmarks] }
          : book
      )
    });
    get().showToast('已添加书签', 'success');
    return created;
  },

  updateBookmark: async (bookmarkId, note) => {
    const updated = await window.folioApi.updateBookmark({ id: bookmarkId, note });
    if (updated) {
      set({
        books: get().books.map((book) =>
          book.id === updated.bookId
            ? {
                ...book,
                bookmarks: book.bookmarks.map((bm) => (bm.id === bookmarkId ? updated : bm))
              }
            : book
        )
      });
      get().showToast('书签备注已更新', 'success');
    }
    return updated;
  },

  deleteBookmark: async (bookId, bookmarkId) => {
    await window.folioApi.deleteBookmark(bookmarkId);
    set({
      books: get().books.map((book) =>
        book.id === bookId
          ? { ...book, bookmarks: book.bookmarks.filter((bm) => bm.id !== bookmarkId) }
          : book
      )
    });
    get().showToast('书签已删除', 'info');
  },

  syncBookProgressLocal: (bookId, chapterId, positionSec, playbackRate) => {
    const now = Date.now();
    set({
      books: get().books.map((book) => {
        if (book.id !== bookId) return book;
        return {
          ...book,
          currentChapterId: chapterId,
          currentPositionSec: positionSec,
          playbackRate: playbackRate ?? book.playbackRate,
          lastPlayedAt: now
        };
      })
    });
  },

  updateChapterDurationLocal: (bookId, chapterId, durationSec) => {
    set({
      books: get().books.map((book) => {
        if (book.id !== bookId) return book;
        const chapters = book.chapters.map((ch) =>
          ch.id === chapterId && ch.durationSec <= 0 ? { ...ch, durationSec } : ch
        );
        const totalDurationSec = chapters.reduce((acc, ch) => acc + ch.durationSec, 0);
        return { ...book, chapters, totalDurationSec };
      })
    });
  }
}));
