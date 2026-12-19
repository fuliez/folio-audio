import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { FolioDatabase } from '../src/main/db/database';
import { LibraryRepository } from '../src/main/db/repositories';
import { BookImporter } from '../src/main/scanner/bookImporter';

/**
 * Generates a minimal valid PCM WAV buffer of the specified duration (in seconds)
 * so BookImporter + music-metadata can be tested without committing audio binaries.
 */
function createSilentWavBuffer(durationSec: number, sampleRate = 8000): Buffer {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = Math.floor(durationSec * sampleRate) * blockAlign;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write('RIFF', 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write('WAVE', 8);
  buffer.write('fmt ', 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write('data', 36);
  buffer.writeUInt32LE(dataSize, 40);

  return buffer;
}

describe('BookImporter integration', () => {
  const tmpDirs: string[] = [];

  afterEach(() => {
    for (const dir of tmpDirs.splice(0)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('imports a folder with natural sort, duration parsing, folder cover detection, and duplicate prevention', async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'folio-import-'));
    tmpDirs.push(root);

    const bookDir = path.join(root, '三体广播剧');
    const coversDir = path.join(root, 'covers');
    fs.mkdirSync(bookDir, { recursive: true });

    fs.writeFileSync(path.join(bookDir, '第10章 终局.wav'), createSilentWavBuffer(4));
    fs.writeFileSync(path.join(bookDir, '第2章 科学边界.wav'), createSilentWavBuffer(3));
    fs.writeFileSync(path.join(bookDir, '第1章 疯狂年代.wav'), createSilentWavBuffer(2));
    // Minimal 1x1 PNG header bytes for cover fallback
    fs.writeFileSync(
      path.join(bookDir, 'cover.png'),
      Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex')
    );

    const db = await FolioDatabase.create(null);
    const repo = new LibraryRepository(db);
    const importer = new BookImporter({ repo, coversDir });

    const first = await importer.importPaths([bookDir]);
    expect(first.errors).toEqual([]);
    expect(first.imported).toHaveLength(1);

    const book = first.imported[0];
    expect(book.title).toBe('三体广播剧');
    expect(book.coverPath).toMatch(/\.png$/);
    expect(fs.existsSync(path.join(coversDir, book.coverPath!))).toBe(true);
    expect(book.chapters.map((c) => c.title)).toEqual([
      '第1章 疯狂年代',
      '第2章 科学边界',
      '第10章 终局'
    ]);
    expect(book.chapters[0].durationSec).toBeCloseTo(2, 0);
    expect(book.chapters[1].durationSec).toBeCloseTo(3, 0);
    expect(book.chapters[2].durationSec).toBeCloseTo(4, 0);
    expect(book.totalDurationSec).toBeCloseTo(9, 0);

    // Re-importing the same folder should be skipped cleanly
    const second = await importer.importPaths([bookDir]);
    expect(second.imported).toHaveLength(0);
    expect(second.skipped).toHaveLength(1);

    db.close();
  });
});
