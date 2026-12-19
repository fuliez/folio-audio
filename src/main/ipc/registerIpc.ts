import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { BrowserWindow, dialog, ipcMain, shell } from 'electron';
import {
  SUPPORTED_AUDIO_EXTENSIONS,
  type AppSettings,
  type BookSkipPatch,
  type CreateBookmarkInput,
  type PlaybackProgressPatch,
  type UpdateBookmarkInput
} from '@shared/types';
import type { LibraryRepository } from '../db/repositories';
import type { BookImporter } from '../scanner/bookImporter';

export function registerIpcHandlers(options: {
  repo: LibraryRepository;
  importer: BookImporter;
  coversDir: string;
  wallpapersDir: string;
}): void {
  const { repo, importer, coversDir, wallpapersDir } = options;

  ipcMain.handle('library:getAll', () => repo.getAllBooks());

  ipcMain.handle('library:getBook', (_event, bookId: string) => repo.getBookById(bookId));

  ipcMain.handle('library:importFolderDialog', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const dialogOpts: Electron.OpenDialogOptions = {
      title: '选择有声书文件夹',
      properties: ['openDirectory', 'multiSelections']
    };
    const res = win
      ? await dialog.showOpenDialog(win, dialogOpts)
      : await dialog.showOpenDialog(dialogOpts);
    if (res.canceled || res.filePaths.length === 0) {
      return { imported: [], skipped: [], errors: [] };
    }
    return importer.importPaths(res.filePaths);
  });

  ipcMain.handle('library:importFilesDialog', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const extensions = Array.from(SUPPORTED_AUDIO_EXTENSIONS).map((ext) => ext.replace(/^\./, ''));
    const dialogOpts: Electron.OpenDialogOptions = {
      title: '选择有声书音频文件',
      properties: ['openFile', 'multiSelections'],
      filters: [{ name: '有声书音频', extensions }]
    };
    const res = win
      ? await dialog.showOpenDialog(win, dialogOpts)
      : await dialog.showOpenDialog(dialogOpts);
    if (res.canceled || res.filePaths.length === 0) {
      return { imported: [], skipped: [], errors: [] };
    }
    return importer.importPaths(res.filePaths);
  });

  ipcMain.handle('library:importPaths', async (_event, targetPaths: string[]) => {
    if (!Array.isArray(targetPaths) || targetPaths.length === 0) {
      return { imported: [], skipped: [], errors: [] };
    }
    return importer.importPaths(targetPaths);
  });

  ipcMain.handle('library:removeBook', (_event, bookId: string) => {
    const { coverPath } = repo.removeBook(bookId);
    if (coverPath) {
      const remaining = repo.getAllBooks();
      const stillReferenced = remaining.some((book) => book.coverPath === coverPath);
      if (!stillReferenced) {
        const coverFile = path.join(coversDir, path.basename(coverPath));
        fs.promises.unlink(coverFile).catch(() => undefined);
      }
    }
  });

  ipcMain.handle(
    'library:updateMetadata',
    (_event, bookId: string, patch: { title?: string; author?: string }) =>
      repo.updateBookMetadata(bookId, patch)
  );

  ipcMain.handle('library:updateSkipConfig', (_event, bookId: string, patch: BookSkipPatch) =>
    repo.updateBookSkipConfig(bookId, patch)
  );

  ipcMain.handle('library:setChapterSkipped', (_event, chapterId: string, isSkipped: boolean) =>
    repo.setChapterSkipped(chapterId, isSkipped)
  );

  ipcMain.handle('library:setMainStartChapter', (_event, bookId: string, chapterIndex: number) =>
    repo.setMainStartChapter(bookId, chapterIndex)
  );

  ipcMain.handle('playback:saveProgress', (_event, patch: PlaybackProgressPatch) => {
    repo.saveProgress(patch);
  });

  ipcMain.handle('bookmarks:create', (_event, input: CreateBookmarkInput) =>
    repo.createBookmark(input)
  );

  ipcMain.handle('bookmarks:update', (_event, input: UpdateBookmarkInput) =>
    repo.updateBookmark(input)
  );

  ipcMain.handle('bookmarks:delete', (_event, bookmarkId: string) => {
    repo.deleteBookmark(bookmarkId);
  });

  ipcMain.handle('settings:get', () => repo.getSettings());

  ipcMain.handle('settings:update', (_event, patch: Partial<AppSettings>) =>
    repo.updateSettings(patch)
  );

  ipcMain.handle('settings:importBackgroundDialog', async (event) => {
    const win = BrowserWindow.fromWebContents(event.sender);
    const dialogOpts: Electron.OpenDialogOptions = {
      title: '选择自定义背景图片',
      properties: ['openFile'],
      filters: [{ name: '背景图片', extensions: ['png', 'jpg', 'jpeg', 'webp', 'gif', 'avif'] }]
    };
    const res = win
      ? await dialog.showOpenDialog(win, dialogOpts)
      : await dialog.showOpenDialog(dialogOpts);
    if (res.canceled || res.filePaths.length === 0) {
      return null;
    }

    const sourceFile = res.filePaths[0];
    const data = await fs.promises.readFile(sourceFile);
    const ext = path.extname(sourceFile).toLowerCase() || '.jpg';
    const hash = crypto.createHash('sha1').update(data).digest('hex').slice(0, 20);
    const fileName = `bg-${hash}${ext}`;

    await fs.promises.mkdir(wallpapersDir, { recursive: true });
    const dest = path.join(wallpapersDir, fileName);
    await fs.promises.writeFile(dest, data);

    const prevBg = repo.getSettings().backgroundImage;
    if (prevBg && prevBg !== fileName) {
      const oldFile = path.join(wallpapersDir, path.basename(prevBg));
      fs.promises.unlink(oldFile).catch(() => undefined);
    }

    return repo.updateSettings({
      backgroundImage: fileName,
      backgroundUseBookCover: false
    });
  });

  ipcMain.handle('settings:clearBackground', async () => {
    const prevBg = repo.getSettings().backgroundImage;
    if (prevBg) {
      const oldFile = path.join(wallpapersDir, path.basename(prevBg));
      fs.promises.unlink(oldFile).catch(() => undefined);
    }
    return repo.updateSettings({
      backgroundImage: null,
      backgroundUseBookCover: false
    });
  });

  ipcMain.handle('system:revealInExplorer', async (_event, targetPath: string) => {
    if (!targetPath) return;
    if (fs.existsSync(targetPath)) {
      shell.showItemInFolder(targetPath);
    }
  });
}
