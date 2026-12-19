import { contextBridge, ipcRenderer, webUtils } from 'electron';
import type {
  AppSettings,
  BookSkipPatch,
  CreateBookmarkInput,
  FolioApi,
  PlaybackProgressPatch,
  UpdateBookmarkInput
} from '@shared/types';

const MEDIA_SCHEME = 'audiobook-media';

const folioApi: FolioApi = {
  getLibrary: () => ipcRenderer.invoke('library:getAll'),
  getBook: (bookId: string) => ipcRenderer.invoke('library:getBook', bookId),
  importFolderDialog: () => ipcRenderer.invoke('library:importFolderDialog'),
  importFilesDialog: () => ipcRenderer.invoke('library:importFilesDialog'),
  importPaths: (paths: string[]) => ipcRenderer.invoke('library:importPaths', paths),
  removeBook: (bookId: string) => ipcRenderer.invoke('library:removeBook', bookId),
  updateBookMetadata: (bookId: string, patch: { title?: string; author?: string }) =>
    ipcRenderer.invoke('library:updateMetadata', bookId, patch),
  updateBookSkipConfig: (bookId: string, patch: BookSkipPatch) =>
    ipcRenderer.invoke('library:updateSkipConfig', bookId, patch),
  setChapterSkipped: (chapterId: string, isSkipped: boolean) =>
    ipcRenderer.invoke('library:setChapterSkipped', chapterId, isSkipped),
  setMainStartChapter: (bookId: string, chapterIndex: number) =>
    ipcRenderer.invoke('library:setMainStartChapter', bookId, chapterIndex),
  saveProgress: (patch: PlaybackProgressPatch) =>
    ipcRenderer.invoke('playback:saveProgress', patch),
  createBookmark: (input: CreateBookmarkInput) => ipcRenderer.invoke('bookmarks:create', input),
  updateBookmark: (input: UpdateBookmarkInput) => ipcRenderer.invoke('bookmarks:update', input),
  deleteBookmark: (bookmarkId: string) => ipcRenderer.invoke('bookmarks:delete', bookmarkId),
  getSettings: () => ipcRenderer.invoke('settings:get'),
  updateSettings: (patch: Partial<AppSettings>) => ipcRenderer.invoke('settings:update', patch),
  importBackgroundDialog: () => ipcRenderer.invoke('settings:importBackgroundDialog'),
  clearBackground: () => ipcRenderer.invoke('settings:clearBackground'),
  getMediaUrl: (filePath: string) =>
    `${MEDIA_SCHEME}://audio/?path=${encodeURIComponent(filePath)}`,
  getCoverUrl: (coverPath: string | null) =>
    coverPath ? `${MEDIA_SCHEME}://cover/${encodeURIComponent(coverPath)}` : null,
  getWallpaperUrl: (wallpaperPath: string | null) =>
    wallpaperPath ? `${MEDIA_SCHEME}://wallpaper/${encodeURIComponent(wallpaperPath)}` : null,
  getPathForFile: (file: File) => webUtils.getPathForFile(file),
  revealInExplorer: (targetPath: string) =>
    ipcRenderer.invoke('system:revealInExplorer', targetPath)
};

contextBridge.exposeInMainWorld('folioApi', folioApi);
