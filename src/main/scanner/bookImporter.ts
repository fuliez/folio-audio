import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { naturalComparePaths } from '@shared/naturalSort';
import {
  COVER_IMAGE_EXTENSIONS,
  SUPPORTED_AUDIO_EXTENSIONS,
  type ImportResult
} from '@shared/types';
import type { LibraryRepository } from '../db/repositories';

export interface EmbeddedChapterInfo {
  title: string;
  startOffsetSec: number;
  durationSec: number;
}

export type EmbeddedChapterExtractor = (
  filePath: string,
  totalDurationSec: number
) => Promise<EmbeddedChapterInfo[]>;

const PRIORITY_COVER_NAMES = ['cover', 'folder', 'front', 'album', 'poster', 'thumb', 'artwork'];

function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, '');
}

function looksLikeSpamOrUrl(value: string): boolean {
  return /https?:\/\/|www\.|\.com|\.cn|\.net/i.test(value);
}

function mimeToExt(mime: string | undefined): string {
  if (!mime) return '.jpg';
  const lower = mime.toLowerCase();
  if (lower.includes('png')) return '.png';
  if (lower.includes('webp')) return '.webp';
  return '.jpg';
}

async function saveCoverBuffer(
  coversDir: string,
  data: Uint8Array,
  ext: string
): Promise<string> {
  await fs.promises.mkdir(coversDir, { recursive: true });
  const hash = crypto.createHash('sha1').update(data).digest('hex').slice(0, 20);
  const safeExt = COVER_IMAGE_EXTENSIONS.has(ext.toLowerCase()) ? ext.toLowerCase() : '.jpg';
  const fileName = `${hash}${safeExt}`;
  const dest = path.join(coversDir, fileName);
  if (!fs.existsSync(dest)) {
    await fs.promises.writeFile(dest, data);
  }
  return fileName;
}

async function findFolderCover(
  folderPath: string,
  coversDir: string,
  strictPriorityOnly = false
): Promise<string | null> {
  let entries: fs.Dirent[];
  try {
    entries = await fs.promises.readdir(folderPath, { withFileTypes: true });
  } catch {
    return null;
  }

  const imageFiles = entries
    .filter(
      (entry) =>
        entry.isFile() &&
        !entry.name.startsWith('.') &&
        COVER_IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())
    )
    .map((entry) => entry.name);

  if (imageFiles.length === 0) return null;

  let chosen: string | undefined;
  for (const priority of PRIORITY_COVER_NAMES) {
    chosen = imageFiles.find((name) => stripExtension(name).toLowerCase() === priority);
    if (chosen) break;
  }

  if (!chosen && !strictPriorityOnly) {
    chosen = imageFiles.sort((a, b) => a.localeCompare(b))[0];
  }

  if (!chosen) return null;

  try {
    const fullPath = path.join(folderPath, chosen);
    const buf = await fs.promises.readFile(fullPath);
    return await saveCoverBuffer(coversDir, buf, path.extname(chosen));
  } catch {
    return null;
  }
}

async function scanAudioFilesInFolder(rootFolder: string): Promise<string[]> {
  const relativeFiles: string[] = [];

  async function walk(currentDir: string, relPrefix: string): Promise<void> {
    let entries: fs.Dirent[];
    try {
      entries = await fs.promises.readdir(currentDir, { withFileTypes: true });
    } catch {
      return;
    }

    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === '__MACOSX') continue;
      const fullPath = path.join(currentDir, entry.name);
      const relPath = relPrefix ? `${relPrefix}/${entry.name}` : entry.name;

      if (entry.isDirectory()) {
        await walk(fullPath, relPath);
      } else if (entry.isFile()) {
        const ext = path.extname(entry.name).toLowerCase();
        if (SUPPORTED_AUDIO_EXTENSIONS.has(ext)) {
          relativeFiles.push(relPath);
        }
      }
    }
  }

  await walk(rootFolder, '');
  relativeFiles.sort(naturalComparePaths);
  return relativeFiles.map((rel) => path.join(rootFolder, ...rel.split('/')));
}

interface ParsedAudioMeta {
  title?: string;
  album?: string;
  artist?: string;
  durationSec: number;
  picture?: { data: Uint8Array; format: string };
}

async function parseAudioMeta(filePath: string, readPicture: boolean): Promise<ParsedAudioMeta> {
  try {
    const { parseFile } = await import('music-metadata');
    const meta = await parseFile(filePath, {
      duration: true,
      skipCovers: !readPicture
    });

    const pic = readPicture ? meta.common.picture?.[0] : undefined;
    return {
      title: meta.common.title?.trim() || undefined,
      album: meta.common.album?.trim() || undefined,
      artist: (meta.common.albumArtist || meta.common.artist)?.trim() || undefined,
      durationSec: Number.isFinite(meta.format.duration) ? Math.max(0, meta.format.duration!) : 0,
      picture: pic ? { data: pic.data, format: pic.format } : undefined
    };
  } catch {
    return { durationSec: 0 };
  }
}

export class BookImporter {
  private readonly repo: LibraryRepository;
  private readonly coversDir: string;
  private readonly chapterExtractor?: EmbeddedChapterExtractor;

  public constructor(options: {
    repo: LibraryRepository;
    coversDir: string;
    chapterExtractor?: EmbeddedChapterExtractor;
  }) {
    this.repo = options.repo;
    this.coversDir = options.coversDir;
    this.chapterExtractor = options.chapterExtractor;
  }

  public async importPaths(targetPaths: string[]): Promise<ImportResult> {
    const result: ImportResult = {
      imported: [],
      skipped: [],
      errors: []
    };

    const uniquePaths = Array.from(new Set(targetPaths.map((p) => path.resolve(p))));

    for (const targetPath of uniquePaths) {
      try {
        const stat = await fs.promises.stat(targetPath);
        if (stat.isDirectory()) {
          await this.importFolder(targetPath, result);
        } else if (stat.isFile()) {
          await this.importSingleFile(targetPath, result);
        }
      } catch (err) {
        result.errors.push({
          path: targetPath,
          message: err instanceof Error ? err.message : '无法读取目标路径'
        });
      }
    }

    return result;
  }

  private async importFolder(folderPath: string, result: ImportResult): Promise<void> {
    const existing = this.repo.findBookBySourcePath(folderPath);
    if (existing) {
      result.skipped.push(folderPath);
      return;
    }

    const audioFiles = await scanAudioFilesInFolder(folderPath);
    if (audioFiles.length === 0) {
      result.errors.push({
        path: folderPath,
        message: '文件夹内未找到受支持的音频文件'
      });
      return;
    }

    // If a folder contains exactly one .m4b file, try extracting embedded chapters too
    if (audioFiles.length === 1 && path.extname(audioFiles[0]).toLowerCase() === '.m4b') {
      await this.importSingleAudioAsBook({
        sourcePath: folderPath,
        sourceType: 'folder',
        audioFilePath: audioFiles[0],
        fallbackTitle: path.basename(folderPath),
        folderForCover: folderPath,
        strictCoverOnly: false,
        result
      });
      return;
    }

    const folderName = path.basename(folderPath);
    let coverPath: string | null = null;
    let detectedAuthor = '未知作者';
    let detectedAlbum: string | undefined;

    const chapters: Array<{
      title: string;
      filePath: string;
      startOffsetSec: number;
      durationSec: number;
    }> = [];

    for (let i = 0; i < audioFiles.length; i++) {
      const filePath = audioFiles[i];
      const needPicture = coverPath === null && i < 3;
      const meta = await parseAudioMeta(filePath, needPicture);

      if (needPicture && meta.picture) {
        coverPath = await saveCoverBuffer(
          this.coversDir,
          meta.picture.data,
          mimeToExt(meta.picture.format)
        );
      }

      if (detectedAuthor === '未知作者' && meta.artist && !looksLikeSpamOrUrl(meta.artist)) {
        detectedAuthor = meta.artist;
      }

      if (!detectedAlbum && meta.album && !looksLikeSpamOrUrl(meta.album)) {
        detectedAlbum = meta.album;
      }

      const rawBaseName = stripExtension(path.basename(filePath));
      const useTagTitle =
        meta.title &&
        !looksLikeSpamOrUrl(meta.title) &&
        meta.title !== detectedAlbum &&
        meta.title !== folderName &&
        /^\d+([._\-\s]*track\d*)?$/i.test(rawBaseName);

      chapters.push({
        title: useTagTitle ? meta.title! : rawBaseName,
        filePath,
        startOffsetSec: 0,
        durationSec: meta.durationSec
      });
    }

    if (!coverPath) {
      coverPath = await findFolderCover(folderPath, this.coversDir, false);
    }

    const bookTitle = folderName || detectedAlbum || '未命名有声书';
    const created = this.repo.createBook({
      title: bookTitle,
      author: detectedAuthor,
      sourcePath: folderPath,
      sourceType: 'folder',
      coverPath,
      chapters
    });

    result.imported.push(created);
  }

  private async importSingleFile(filePath: string, result: ImportResult): Promise<void> {
    const ext = path.extname(filePath).toLowerCase();
    if (!SUPPORTED_AUDIO_EXTENSIONS.has(ext)) {
      result.errors.push({
        path: filePath,
        message: `不支持的音频格式: ${ext || '未知'}`
      });
      return;
    }

    const existing = this.repo.findBookBySourcePath(filePath);
    if (existing) {
      result.skipped.push(filePath);
      return;
    }

    await this.importSingleAudioAsBook({
      sourcePath: filePath,
      sourceType: 'file',
      audioFilePath: filePath,
      fallbackTitle: stripExtension(path.basename(filePath)),
      folderForCover: path.dirname(filePath),
      strictCoverOnly: true,
      result
    });
  }

  private async importSingleAudioAsBook(options: {
    sourcePath: string;
    sourceType: 'folder' | 'file';
    audioFilePath: string;
    fallbackTitle: string;
    folderForCover: string;
    strictCoverOnly: boolean;
    result: ImportResult;
  }): Promise<void> {
    const {
      sourcePath,
      sourceType,
      audioFilePath,
      fallbackTitle,
      folderForCover,
      strictCoverOnly,
      result
    } = options;

    const meta = await parseAudioMeta(audioFilePath, true);
    let coverPath: string | null = null;

    if (meta.picture) {
      coverPath = await saveCoverBuffer(
        this.coversDir,
        meta.picture.data,
        mimeToExt(meta.picture.format)
      );
    } else {
      coverPath = await findFolderCover(folderForCover, this.coversDir, strictCoverOnly);
    }

    const candidateTitle =
      meta.album && !looksLikeSpamOrUrl(meta.album)
        ? meta.album
        : meta.title && !looksLikeSpamOrUrl(meta.title)
          ? meta.title
          : fallbackTitle;
    const author =
      meta.artist && !looksLikeSpamOrUrl(meta.artist) ? meta.artist : '未知作者';

    let embeddedChapters: EmbeddedChapterInfo[] = [];
    const ext = path.extname(audioFilePath).toLowerCase();
    if (this.chapterExtractor && (ext === '.m4b' || ext === '.m4a')) {
      try {
        embeddedChapters = await this.chapterExtractor(audioFilePath, meta.durationSec);
      } catch {
        embeddedChapters = [];
      }
    }

    const chapters =
      embeddedChapters.length > 0
        ? embeddedChapters.map((ch) => ({
            title: ch.title,
            filePath: audioFilePath,
            startOffsetSec: ch.startOffsetSec,
            durationSec: ch.durationSec
          }))
        : [
            {
              title: meta.title && !looksLikeSpamOrUrl(meta.title) ? meta.title : fallbackTitle,
              filePath: audioFilePath,
              startOffsetSec: 0,
              durationSec: meta.durationSec
            }
          ];

    const created = this.repo.createBook({
      title: candidateTitle,
      author,
      sourcePath,
      sourceType,
      coverPath,
      chapters
    });

    result.imported.push(created);
  }
}
