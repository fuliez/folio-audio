import crypto from 'crypto';
import type { BindParams, SqlValue } from 'sql.js';
import {
  DEFAULT_APP_SETTINGS,
  type AppSettings,
  type Book,
  type Bookmark,
  type BookSkipPatch,
  type BookWithChapters,
  type Chapter,
  type CreateBookmarkInput,
  type PlaybackProgressPatch,
  type SourceType,
  type UpdateBookmarkInput
} from '@shared/types';
import { normalizeThemeId } from '@shared/themes';
import { clampPlaybackRate } from '@shared/timeCalc';
import type { FolioDatabase } from './database';

type RowObject = Record<string, SqlValue>;

function queryAll(db: FolioDatabase['db'], sql: string, params?: BindParams): RowObject[] {
  const stmt = db.prepare(sql);
  try {
    if (params !== undefined) {
      stmt.bind(params);
    }
    const rows: RowObject[] = [];
    while (stmt.step()) {
      rows.push(stmt.getAsObject());
    }
    return rows;
  } finally {
    stmt.free();
  }
}

function queryOne(db: FolioDatabase['db'], sql: string, params?: BindParams): RowObject | null {
  const rows = queryAll(db, sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function mapBook(row: RowObject): Book {
  return {
    id: String(row.id),
    title: String(row.title),
    author: String(row.author),
    sourcePath: String(row.source_path),
    sourceType: String(row.source_type) as SourceType,
    coverPath: row.cover_path ? String(row.cover_path) : null,
    totalDurationSec: Number(row.total_duration_sec ?? 0),
    currentChapterId: row.current_chapter_id ? String(row.current_chapter_id) : null,
    currentPositionSec: Number(row.current_position_sec ?? 0),
    playbackRate: clampPlaybackRate(Number(row.playback_rate ?? 1.0)),
    useGlobalSkip: Number(row.use_global_skip ?? 1) === 1,
    introSkipSec: Number(row.intro_skip_sec ?? 0),
    outroSkipSec: Number(row.outro_skip_sec ?? 0),
    mainStartChapterIndex: Number(row.main_start_chapter_index ?? 0),
    lastPlayedAt: row.last_played_at != null ? Number(row.last_played_at) : null,
    createdAt: Number(row.created_at)
  };
}

function mapChapter(row: RowObject): Chapter {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    chapterIndex: Number(row.chapter_index),
    title: String(row.title),
    filePath: String(row.file_path),
    startOffsetSec: Number(row.start_offset_sec ?? 0),
    durationSec: Number(row.duration_sec ?? 0),
    isSkipped: Number(row.is_skipped ?? 0) === 1
  };
}

function mapBookmark(row: RowObject): Bookmark {
  return {
    id: String(row.id),
    bookId: String(row.book_id),
    chapterId: String(row.chapter_id),
    positionSec: Number(row.position_sec ?? 0),
    note: String(row.note ?? ''),
    createdAt: Number(row.created_at)
  };
}

export interface NewBookPayload {
  title: string;
  author: string;
  sourcePath: string;
  sourceType: SourceType;
  coverPath: string | null;
  playbackRate?: number;
  chapters: Array<{
    title: string;
    filePath: string;
    startOffsetSec: number;
    durationSec: number;
  }>;
}

export class LibraryRepository {
  private readonly folioDb: FolioDatabase;
  private readonly allowedMediaPaths = new Set<string>();

  public constructor(folioDb: FolioDatabase) {
    this.folioDb = folioDb;
    this.refreshAllowedMediaPaths();
  }

  private normalizePathKey(filePath: string): string {
    return filePath.replace(/\\/g, '/').toLowerCase();
  }

  public refreshAllowedMediaPaths(): void {
    this.allowedMediaPaths.clear();
    const rows = queryAll(this.folioDb.db, 'SELECT DISTINCT file_path FROM chapters');
    for (const row of rows) {
      if (row.file_path) {
        this.allowedMediaPaths.add(this.normalizePathKey(String(row.file_path)));
      }
    }
  }

  public isMediaPathAllowed(filePath: string): boolean {
    return this.allowedMediaPaths.has(this.normalizePathKey(filePath));
  }

  public getAllBooks(): BookWithChapters[] {
    const bookRows = queryAll(
      this.folioDb.db,
      `SELECT * FROM books ORDER BY COALESCE(last_played_at, created_at) DESC, created_at DESC`
    );
    const chapterRows = queryAll(
      this.folioDb.db,
      `SELECT * FROM chapters ORDER BY book_id, chapter_index ASC`
    );
    const bookmarkRows = queryAll(
      this.folioDb.db,
      `SELECT * FROM bookmarks ORDER BY created_at DESC`
    );

    const chaptersByBook = new Map<string, Chapter[]>();
    for (const row of chapterRows) {
      const ch = mapChapter(row);
      const list = chaptersByBook.get(ch.bookId);
      if (list) list.push(ch);
      else chaptersByBook.set(ch.bookId, [ch]);
    }

    const bookmarksByBook = new Map<string, Bookmark[]>();
    for (const row of bookmarkRows) {
      const bm = mapBookmark(row);
      const list = bookmarksByBook.get(bm.bookId);
      if (list) list.push(bm);
      else bookmarksByBook.set(bm.bookId, [bm]);
    }

    return bookRows.map((row) => {
      const book = mapBook(row);
      return {
        ...book,
        chapters: chaptersByBook.get(book.id) ?? [],
        bookmarks: bookmarksByBook.get(book.id) ?? []
      };
    });
  }

  public getBookById(bookId: string): BookWithChapters | null {
    const bookRow = queryOne(this.folioDb.db, 'SELECT * FROM books WHERE id = ?', [bookId]);
    if (!bookRow) return null;

    const book = mapBook(bookRow);
    const chapters = queryAll(
      this.folioDb.db,
      'SELECT * FROM chapters WHERE book_id = ? ORDER BY chapter_index ASC',
      [bookId]
    ).map(mapChapter);
    const bookmarks = queryAll(
      this.folioDb.db,
      'SELECT * FROM bookmarks WHERE book_id = ? ORDER BY created_at DESC',
      [bookId]
    ).map(mapBookmark);

    return { ...book, chapters, bookmarks };
  }

  public findBookBySourcePath(sourcePath: string): BookWithChapters | null {
    const row = queryOne(this.folioDb.db, 'SELECT id FROM books WHERE source_path = ?', [
      sourcePath
    ]);
    if (!row || !row.id) return null;
    return this.getBookById(String(row.id));
  }

  public createBook(payload: NewBookPayload): BookWithChapters {
    const now = Date.now();
    const bookId = crypto.randomUUID();
    const totalDurationSec = payload.chapters.reduce((sum, ch) => sum + ch.durationSec, 0);
    const settings = this.getSettings();
    const playbackRate = clampPlaybackRate(payload.playbackRate ?? settings.defaultPlaybackRate);

    const chapterEntries = payload.chapters.map((ch, idx) => ({
      id: crypto.randomUUID(),
      bookId,
      chapterIndex: idx,
      title: ch.title,
      filePath: ch.filePath,
      startOffsetSec: ch.startOffsetSec,
      durationSec: ch.durationSec,
      isSkipped: 0
    }));

    const firstChapterId = chapterEntries.length > 0 ? chapterEntries[0].id : null;

    this.folioDb.db.run('BEGIN TRANSACTION');
    try {
      this.folioDb.db.run(
        `INSERT INTO books (
          id, title, author, source_path, source_type, cover_path,
          total_duration_sec, current_chapter_id, current_position_sec,
          playback_rate, use_global_skip, intro_skip_sec, outro_skip_sec,
          main_start_chapter_index, last_played_at, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          bookId,
          payload.title,
          payload.author,
          payload.sourcePath,
          payload.sourceType,
          payload.coverPath,
          totalDurationSec,
          firstChapterId,
          0,
          playbackRate,
          1,
          0,
          0,
          0,
          null,
          now
        ]
      );

      for (const ch of chapterEntries) {
        this.folioDb.db.run(
          `INSERT INTO chapters (
            id, book_id, chapter_index, title, file_path,
            start_offset_sec, duration_sec, is_skipped
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            ch.id,
            ch.bookId,
            ch.chapterIndex,
            ch.title,
            ch.filePath,
            ch.startOffsetSec,
            ch.durationSec,
            ch.isSkipped
          ]
        );
        this.allowedMediaPaths.add(this.normalizePathKey(ch.filePath));
      }

      this.folioDb.db.run('COMMIT');
    } catch (error) {
      this.folioDb.db.run('ROLLBACK');
      throw error;
    }

    this.folioDb.markDirty(true);
    return this.getBookById(bookId)!;
  }

  public removeBook(bookId: string): { coverPath: string | null } {
    const existing = queryOne(this.folioDb.db, 'SELECT cover_path FROM books WHERE id = ?', [
      bookId
    ]);
    const coverPath = existing?.cover_path ? String(existing.cover_path) : null;

    this.folioDb.db.run('DELETE FROM books WHERE id = ?', [bookId]);
    this.refreshAllowedMediaPaths();
    this.folioDb.markDirty(true);
    return { coverPath };
  }

  public updateBookMetadata(
    bookId: string,
    patch: { title?: string; author?: string }
  ): BookWithChapters | null {
    const existing = this.getBookById(bookId);
    if (!existing) return null;

    const title = patch.title !== undefined ? patch.title.trim() || existing.title : existing.title;
    const author =
      patch.author !== undefined ? patch.author.trim() || '未知作者' : existing.author;

    this.folioDb.db.run('UPDATE books SET title = ?, author = ? WHERE id = ?', [
      title,
      author,
      bookId
    ]);
    this.folioDb.markDirty(true);
    return this.getBookById(bookId);
  }

  public updateBookSkipConfig(bookId: string, patch: BookSkipPatch): BookWithChapters | null {
    const existing = this.getBookById(bookId);
    if (!existing) return null;

    const useGlobalSkip =
      patch.useGlobalSkip !== undefined ? (patch.useGlobalSkip ? 1 : 0) : existing.useGlobalSkip ? 1 : 0;
    const introSkipSec =
      patch.introSkipSec !== undefined
        ? Math.max(0, Number(patch.introSkipSec) || 0)
        : existing.introSkipSec;
    const outroSkipSec =
      patch.outroSkipSec !== undefined
        ? Math.max(0, Number(patch.outroSkipSec) || 0)
        : existing.outroSkipSec;
    const mainStartChapterIndex =
      patch.mainStartChapterIndex !== undefined
        ? Math.max(0, Math.floor(patch.mainStartChapterIndex))
        : existing.mainStartChapterIndex;

    this.folioDb.db.run(
      `UPDATE books
       SET use_global_skip = ?, intro_skip_sec = ?, outro_skip_sec = ?, main_start_chapter_index = ?
       WHERE id = ?`,
      [useGlobalSkip, introSkipSec, outroSkipSec, mainStartChapterIndex, bookId]
    );
    this.folioDb.markDirty(true);
    return this.getBookById(bookId);
  }

  public setChapterSkipped(chapterId: string, isSkipped: boolean): BookWithChapters | null {
    const row = queryOne(this.folioDb.db, 'SELECT book_id FROM chapters WHERE id = ?', [chapterId]);
    if (!row || !row.book_id) return null;

    this.folioDb.db.run('UPDATE chapters SET is_skipped = ? WHERE id = ?', [
      isSkipped ? 1 : 0,
      chapterId
    ]);
    this.folioDb.markDirty(true);
    return this.getBookById(String(row.book_id));
  }

  public setMainStartChapter(bookId: string, chapterIndex: number): BookWithChapters | null {
    const book = this.getBookById(bookId);
    if (!book || book.chapters.length === 0) return null;

    const clampedIndex = Math.max(0, Math.min(chapterIndex, book.chapters.length - 1));
    const targetChapter = book.chapters[clampedIndex];

    this.folioDb.db.run('BEGIN TRANSACTION');
    try {
      this.folioDb.db.run('UPDATE books SET main_start_chapter_index = ? WHERE id = ?', [
        clampedIndex,
        bookId
      ]);
      // Mark all pre-content chapters before clampedIndex as skipped
      this.folioDb.db.run(
        'UPDATE chapters SET is_skipped = 1 WHERE book_id = ? AND chapter_index < ?',
        [bookId, clampedIndex]
      );
      // Ensure the chosen main start chapter itself is playable
      this.folioDb.db.run(
        'UPDATE chapters SET is_skipped = 0 WHERE book_id = ? AND chapter_index = ?',
        [bookId, clampedIndex]
      );

      // If current chapter is now before main start and book hasn't progressed beyond it, jump to main start
      const currentChapter = book.chapters.find((c) => c.id === book.currentChapterId);
      if (!currentChapter || currentChapter.chapterIndex < clampedIndex) {
        this.folioDb.db.run(
          'UPDATE books SET current_chapter_id = ?, current_position_sec = 0 WHERE id = ?',
          [targetChapter.id, bookId]
        );
      }

      this.folioDb.db.run('COMMIT');
    } catch (error) {
      this.folioDb.db.run('ROLLBACK');
      throw error;
    }

    this.folioDb.markDirty(true);
    return this.getBookById(bookId);
  }

  public saveProgress(patch: PlaybackProgressPatch): void {
    const now = Date.now();
    const pos = Math.max(0, Number(patch.positionSec) || 0);

    if (patch.playbackRate !== undefined) {
      this.folioDb.db.run(
        `UPDATE books
         SET current_chapter_id = ?, current_position_sec = ?, playback_rate = ?, last_played_at = ?
         WHERE id = ?`,
        [patch.chapterId, pos, clampPlaybackRate(patch.playbackRate), now, patch.bookId]
      );
    } else {
      this.folioDb.db.run(
        `UPDATE books
         SET current_chapter_id = ?, current_position_sec = ?, last_played_at = ?
         WHERE id = ?`,
        [patch.chapterId, pos, now, patch.bookId]
      );
    }

    this.folioDb.markDirty(false);
  }

  public createBookmark(input: CreateBookmarkInput): Bookmark {
    const id = crypto.randomUUID();
    const createdAt = Date.now();
    const pos = Math.max(0, Number(input.positionSec) || 0);
    const note = input.note.trim();

    this.folioDb.db.run(
      `INSERT INTO bookmarks (id, book_id, chapter_id, position_sec, note, created_at)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, input.bookId, input.chapterId, pos, note, createdAt]
    );
    this.folioDb.markDirty(true);

    return {
      id,
      bookId: input.bookId,
      chapterId: input.chapterId,
      positionSec: pos,
      note,
      createdAt
    };
  }

  public updateBookmark(input: UpdateBookmarkInput): Bookmark | null {
    const existing = queryOne(this.folioDb.db, 'SELECT * FROM bookmarks WHERE id = ?', [input.id]);
    if (!existing) return null;

    const note = input.note.trim();
    this.folioDb.db.run('UPDATE bookmarks SET note = ? WHERE id = ?', [note, input.id]);
    this.folioDb.markDirty(true);
    return { ...mapBookmark(existing), note };
  }

  public deleteBookmark(bookmarkId: string): void {
    this.folioDb.db.run('DELETE FROM bookmarks WHERE id = ?', [bookmarkId]);
    this.folioDb.markDirty(true);
  }

  public getSettings(): AppSettings {
    const rows = queryAll(this.folioDb.db, 'SELECT key, value FROM settings');
    const merged: Record<string, unknown> = { ...DEFAULT_APP_SETTINGS };

    for (const row of rows) {
      const key = String(row.key);
      if (key in DEFAULT_APP_SETTINGS) {
        try {
          merged[key] = JSON.parse(String(row.value));
        } catch {
          // Ignore malformed value and keep default
        }
      }
    }

    merged.theme = normalizeThemeId(merged.theme);
    return merged as unknown as AppSettings;
  }

  public updateSettings(patch: Partial<AppSettings>): AppSettings {
    const current = this.getSettings();
    const next: AppSettings = {
      ...current,
      ...patch,
      theme: normalizeThemeId(patch.theme ?? current.theme),
      globalIntroSkipSec: Math.max(
        0,
        Number(patch.globalIntroSkipSec ?? current.globalIntroSkipSec) || 0
      ),
      globalOutroSkipSec: Math.max(
        0,
        Number(patch.globalOutroSkipSec ?? current.globalOutroSkipSec) || 0
      ),
      rewindStepSec: Math.max(
        1,
        Math.min(300, Math.round(Number(patch.rewindStepSec ?? current.rewindStepSec) || 15))
      ),
      forwardStepSec: Math.max(
        1,
        Math.min(300, Math.round(Number(patch.forwardStepSec ?? current.forwardStepSec) || 30))
      ),
      defaultPlaybackRate: clampPlaybackRate(
        patch.defaultPlaybackRate ?? current.defaultPlaybackRate
      ),
      autoRewindPauseThresholdSec: Math.max(
        5,
        Math.round(
          Number(patch.autoRewindPauseThresholdSec ?? current.autoRewindPauseThresholdSec) || 60
        )
      ),
      autoRewindSec: Math.max(
        1,
        Math.min(60, Math.round(Number(patch.autoRewindSec ?? current.autoRewindSec) || 5))
      ),
      sleepTimerFadeSec: Math.max(
        0,
        Math.min(30, Math.round(Number(patch.sleepTimerFadeSec ?? current.sleepTimerFadeSec) || 0))
      ),
      volume: Math.min(1, Math.max(0, Number(patch.volume ?? current.volume))),
      backgroundImage:
        patch.backgroundImage !== undefined ? patch.backgroundImage : current.backgroundImage,
      backgroundUseBookCover: Boolean(
        patch.backgroundUseBookCover ?? current.backgroundUseBookCover
      ),
      backgroundFadeStyle:
        patch.backgroundFadeStyle === 'soft-veil' ||
        patch.backgroundFadeStyle === 'vignette' ||
        patch.backgroundFadeStyle === 'top-fade'
          ? patch.backgroundFadeStyle
          : current.backgroundFadeStyle,
      backgroundOpacity: Math.min(
        0.85,
        Math.max(
          0.05,
          Math.round(Number(patch.backgroundOpacity ?? current.backgroundOpacity) * 100) / 100
        )
      ),
      backgroundBlurPx: Math.min(
        24,
        Math.max(0, Math.round(Number(patch.backgroundBlurPx ?? current.backgroundBlurPx) || 0))
      ),
      backgroundGlassPanels: Boolean(
        patch.backgroundGlassPanels ?? current.backgroundGlassPanels
      )
    };

    this.folioDb.db.run('BEGIN TRANSACTION');
    try {
      for (const [key, value] of Object.entries(next)) {
        this.folioDb.db.run('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
          key,
          JSON.stringify(value)
        ]);
      }
      this.folioDb.db.run('COMMIT');
    } catch (error) {
      this.folioDb.db.run('ROLLBACK');
      throw error;
    }

    this.folioDb.markDirty(true);
    return next;
  }
}
