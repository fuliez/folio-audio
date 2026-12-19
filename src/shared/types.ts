import { DEFAULT_THEME_ID, type ThemeId } from './themes';

export type { ThemeId };
export type ThemeMode = ThemeId;

export type SourceType = 'folder' | 'file';

export type BackgroundFadeStyle = 'top-fade' | 'soft-veil' | 'vignette';

export interface Book {
  id: string;
  title: string;
  author: string;
  sourcePath: string;
  sourceType: SourceType;
  coverPath: string | null;
  totalDurationSec: number;
  currentChapterId: string | null;
  currentPositionSec: number;
  playbackRate: number;
  useGlobalSkip: boolean;
  introSkipSec: number;
  outroSkipSec: number;
  mainStartChapterIndex: number;
  lastPlayedAt: number | null;
  createdAt: number;
}

export interface Chapter {
  id: string;
  bookId: string;
  chapterIndex: number;
  title: string;
  filePath: string;
  startOffsetSec: number;
  durationSec: number;
  isSkipped: boolean;
}

export interface Bookmark {
  id: string;
  bookId: string;
  chapterId: string;
  positionSec: number;
  note: string;
  createdAt: number;
}

export interface BookWithChapters extends Book {
  chapters: Chapter[];
  bookmarks: Bookmark[];
}

export interface AppSettings {
  theme: ThemeMode;
  globalIntroSkipSec: number;
  globalOutroSkipSec: number;
  rewindStepSec: number;
  forwardStepSec: number;
  defaultPlaybackRate: number;
  autoRewindEnabled: boolean;
  autoRewindPauseThresholdSec: number;
  autoRewindSec: number;
  sleepTimerFadeSec: number;
  volume: number;
  muted: boolean;
  backgroundImage: string | null;
  backgroundUseBookCover: boolean;
  backgroundFadeStyle: BackgroundFadeStyle;
  backgroundOpacity: number;
  backgroundBlurPx: number;
  backgroundGlassPanels: boolean;
}

export const DEFAULT_APP_SETTINGS: AppSettings = {
  theme: DEFAULT_THEME_ID,
  globalIntroSkipSec: 0,
  globalOutroSkipSec: 0,
  rewindStepSec: 15,
  forwardStepSec: 30,
  defaultPlaybackRate: 1.0,
  autoRewindEnabled: true,
  autoRewindPauseThresholdSec: 60,
  autoRewindSec: 5,
  sleepTimerFadeSec: 10,
  volume: 1.0,
  muted: false,
  backgroundImage: null,
  backgroundUseBookCover: false,
  backgroundFadeStyle: 'top-fade',
  backgroundOpacity: 0.34,
  backgroundBlurPx: 4,
  backgroundGlassPanels: true
};

export interface BookSkipPatch {
  useGlobalSkip?: boolean;
  introSkipSec?: number;
  outroSkipSec?: number;
  mainStartChapterIndex?: number;
}

export interface PlaybackProgressPatch {
  bookId: string;
  chapterId: string;
  positionSec: number;
  playbackRate?: number;
}

export interface ImportResult {
  imported: BookWithChapters[];
  skipped: string[];
  errors: Array<{ path: string; message: string }>;
}

export interface CreateBookmarkInput {
  bookId: string;
  chapterId: string;
  positionSec: number;
  note: string;
}

export interface UpdateBookmarkInput {
  id: string;
  note: string;
}

export interface FolioApi {
  getLibrary: () => Promise<BookWithChapters[]>;
  getBook: (bookId: string) => Promise<BookWithChapters | null>;
  importFolderDialog: () => Promise<ImportResult>;
  importFilesDialog: () => Promise<ImportResult>;
  importPaths: (paths: string[]) => Promise<ImportResult>;
  removeBook: (bookId: string) => Promise<void>;
  updateBookMetadata: (bookId: string, patch: { title?: string; author?: string }) => Promise<BookWithChapters | null>;
  updateBookSkipConfig: (bookId: string, patch: BookSkipPatch) => Promise<BookWithChapters | null>;
  setChapterSkipped: (chapterId: string, isSkipped: boolean) => Promise<BookWithChapters | null>;
  setMainStartChapter: (bookId: string, chapterIndex: number) => Promise<BookWithChapters | null>;
  saveProgress: (patch: PlaybackProgressPatch) => Promise<void>;
  createBookmark: (input: CreateBookmarkInput) => Promise<Bookmark>;
  updateBookmark: (input: UpdateBookmarkInput) => Promise<Bookmark | null>;
  deleteBookmark: (bookmarkId: string) => Promise<void>;
  getSettings: () => Promise<AppSettings>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  importBackgroundDialog: () => Promise<AppSettings | null>;
  clearBackground: () => Promise<AppSettings>;
  getMediaUrl: (filePath: string) => string;
  getCoverUrl: (coverPath: string | null) => string | null;
  getWallpaperUrl: (wallpaperPath: string | null) => string | null;
  getPathForFile: (file: File) => string;
  revealInExplorer: (targetPath: string) => Promise<void>;
}

export const SUPPORTED_AUDIO_EXTENSIONS = new Set([
  '.mp3',
  '.m4b',
  '.m4a',
  '.flac',
  '.ogg',
  '.wav',
  '.aac',
  '.opus',
  '.webm'
]);

export const COVER_IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp']);
