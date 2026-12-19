import fs from 'fs';
import path from 'path';
import { createRequire } from 'module';
import initSqlJs, { type Database, type SqlJsStatic } from 'sql.js';

let sqlJsPromise: Promise<SqlJsStatic> | null = null;

function getSqlJs(): Promise<SqlJsStatic> {
  if (!sqlJsPromise) {
    const req = createRequire(import.meta.url);
    const wasmPath = req.resolve('sql.js/dist/sql-wasm.wasm');
    const wasmBinary = fs.readFileSync(wasmPath);
    sqlJsPromise = initSqlJs({ wasmBinary: wasmBinary.buffer.slice(wasmBinary.byteOffset, wasmBinary.byteOffset + wasmBinary.byteLength) });
  }
  return sqlJsPromise;
}

const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS books (
  id TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  author TEXT NOT NULL,
  source_path TEXT NOT NULL UNIQUE,
  source_type TEXT NOT NULL,
  cover_path TEXT,
  total_duration_sec REAL NOT NULL DEFAULT 0,
  current_chapter_id TEXT,
  current_position_sec REAL NOT NULL DEFAULT 0,
  playback_rate REAL NOT NULL DEFAULT 1.0,
  use_global_skip INTEGER NOT NULL DEFAULT 1,
  intro_skip_sec REAL NOT NULL DEFAULT 0,
  outro_skip_sec REAL NOT NULL DEFAULT 0,
  main_start_chapter_index INTEGER NOT NULL DEFAULT 0,
  last_played_at INTEGER,
  created_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS chapters (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  chapter_index INTEGER NOT NULL,
  title TEXT NOT NULL,
  file_path TEXT NOT NULL,
  start_offset_sec REAL NOT NULL DEFAULT 0,
  duration_sec REAL NOT NULL DEFAULT 0,
  is_skipped INTEGER NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_chapters_book ON chapters(book_id, chapter_index);

CREATE TABLE IF NOT EXISTS bookmarks (
  id TEXT PRIMARY KEY,
  book_id TEXT NOT NULL REFERENCES books(id) ON DELETE CASCADE,
  chapter_id TEXT NOT NULL REFERENCES chapters(id) ON DELETE CASCADE,
  position_sec REAL NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_bookmarks_book ON bookmarks(book_id, created_at DESC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);
`;

export class FolioDatabase {
  public readonly db: Database;
  private readonly filePath: string | null;
  private flushTimer: NodeJS.Timeout | null = null;
  private dirty = false;

  private constructor(db: Database, filePath: string | null) {
    this.db = db;
    this.filePath = filePath;
  }

  public static async create(filePath: string | null = null): Promise<FolioDatabase> {
    const SQL = await getSqlJs();
    let db: Database;

    if (filePath && fs.existsSync(filePath)) {
      const bytes = fs.readFileSync(filePath);
      db = new SQL.Database(new Uint8Array(bytes));
    } else {
      db = new SQL.Database();
    }

    db.run(SCHEMA_SQL);
    const instance = new FolioDatabase(db, filePath);
    if (filePath && !fs.existsSync(filePath)) {
      instance.flushNow();
    }
    return instance;
  }

  public markDirty(immediate = false): void {
    this.dirty = true;
    if (!this.filePath) return;

    if (immediate) {
      this.flushNow();
      return;
    }

    if (this.flushTimer) return;
    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      this.flushNow();
    }, 600);
  }

  public flushNow(): void {
    if (this.flushTimer) {
      clearTimeout(this.flushTimer);
      this.flushTimer = null;
    }
    if (!this.filePath) {
      this.dirty = false;
      return;
    }

    const dir = path.dirname(this.filePath);
    if (!fs.existsSync(dir)) {
      fs.mkdirSync(dir, { recursive: true });
    }

    const data = this.db.export();
    const tmpPath = `${this.filePath}.tmp`;
    fs.writeFileSync(tmpPath, Buffer.from(data));
    fs.renameSync(tmpPath, this.filePath);
    this.dirty = false;
  }

  public close(): void {
    if (this.dirty) {
      this.flushNow();
    }
    this.db.close();
  }
}
