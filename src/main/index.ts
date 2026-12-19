import path from 'path';
import { app, BrowserWindow, shell } from 'electron';
import { FolioDatabase } from './db/database';
import { LibraryRepository } from './db/repositories';
import {
  registerMediaProtocolHandler,
  registerMediaSchemePrivileges
} from './protocol/mediaProtocol';
import { BookImporter } from './scanner/bookImporter';
import { extractM4bChapters } from './scanner/m4bChapters';
import { registerIpcHandlers } from './ipc/registerIpc';

// Must be called before app.whenReady() so <audio> supports streaming + range requests
registerMediaSchemePrivileges();

let mainWindow: BrowserWindow | null = null;
let folioDb: FolioDatabase | null = null;

function createMainWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1240,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    title: 'FolioAudio · 声阅',
    backgroundColor: '#0b0e14',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, '../preload/index.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true
    }
  });

  mainWindow.on('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url);
    return { action: 'deny' };
  });

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL);
  } else {
    mainWindow.loadFile(path.join(__dirname, '../renderer/index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

const gotSingleInstanceLock = app.requestSingleInstanceLock();
if (!gotSingleInstanceLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.whenReady().then(async () => {
    const userDataDir = app.getPath('userData');
    const dbPath = path.join(userDataDir, 'folio-audio.db');
    const coversDir = path.join(userDataDir, 'covers');
    const wallpapersDir = path.join(userDataDir, 'wallpapers');

    folioDb = await FolioDatabase.create(dbPath);
    const repo = new LibraryRepository(folioDb);
    const importer = new BookImporter({
      repo,
      coversDir,
      chapterExtractor: extractM4bChapters
    });

    registerMediaProtocolHandler({
      coversDir,
      wallpapersDir,
      isAudioPathAllowed: (filePath) => repo.isMediaPathAllowed(filePath)
    });

    registerIpcHandlers({ repo, importer, coversDir, wallpapersDir });
    createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow();
      }
    });
  });

  app.on('before-quit', () => {
    folioDb?.close();
    folioDb = null;
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
