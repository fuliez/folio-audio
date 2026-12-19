import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { FolioDatabase } from '../src/main/db/database';
import { LibraryRepository } from '../src/main/db/repositories';

describe('LibraryRepository (SQLite persistence)', () => {
  const tmpFiles: string[] = [];

  afterEach(() => {
    for (const file of tmpFiles.splice(0)) {
      if (fs.existsSync(file)) fs.unlinkSync(file);
    }
  });

  it('persists books, skip configs, progress, and settings across DB reopen', async () => {
    const dbPath = path.join(os.tmpdir(), `folio-test-${Date.now()}-${Math.random()}.db`);
    tmpFiles.push(dbPath);

    const db1 = await FolioDatabase.create(dbPath);
    const repo1 = new LibraryRepository(db1);

    const book = repo1.createBook({
      title: '三体',
      author: '刘慈欣',
      sourcePath: 'C:\\Books\\ThreeBody',
      sourceType: 'folder',
      coverPath: null,
      chapters: [
        { title: '预告片', filePath: 'C:\\Books\\ThreeBody\\00.mp3', startOffsetSec: 0, durationSec: 45 },
        { title: '第1章', filePath: 'C:\\Books\\ThreeBody\\01.mp3', startOffsetSec: 0, durationSec: 600 },
        { title: '第2章', filePath: 'C:\\Books\\ThreeBody\\02.mp3', startOffsetSec: 0, durationSec: 650 }
      ]
    });

    repo1.updateBookSkipConfig(book.id, {
      useGlobalSkip: false,
      introSkipSec: 15,
      outroSkipSec: 20
    });
    repo1.setMainStartChapter(book.id, 1);
    repo1.saveProgress({
      bookId: book.id,
      chapterId: book.chapters[1].id,
      positionSec: 123.4,
      playbackRate: 1.5
    });
    repo1.updateSettings({
      theme: 'forest-sage',
      rewindStepSec: 10,
      forwardStepSec: 45,
      autoRewindEnabled: true,
      autoRewindPauseThresholdSec: 90,
      autoRewindSec: 4,
      sleepTimerFadeSec: 12,
      backgroundImage: 'bg-sample.jpg',
      backgroundFadeStyle: 'top-fade',
      backgroundOpacity: 0.4,
      backgroundBlurPx: 6,
      backgroundGlassPanels: true
    });
    const bm = repo1.createBookmark({
      bookId: book.id,
      chapterId: book.chapters[1].id,
      positionSec: 123.4,
      note: '三体世界首次出现'
    });
    repo1.updateBookmark({ id: bm.id, note: '三体世界首次出现（关键伏笔）' });
    db1.close();

    // Reopen from disk to prove persistence
    const db2 = await FolioDatabase.create(dbPath);
    const repo2 = new LibraryRepository(db2);
    const reloaded = repo2.getBookById(book.id);
    const settings = repo2.getSettings();

    expect(reloaded).not.toBeNull();
    expect(reloaded!.introSkipSec).toBe(15);
    expect(reloaded!.outroSkipSec).toBe(20);
    expect(reloaded!.useGlobalSkip).toBe(false);
    expect(reloaded!.mainStartChapterIndex).toBe(1);
    expect(reloaded!.chapters[0].isSkipped).toBe(true);
    expect(reloaded!.chapters[1].isSkipped).toBe(false);
    expect(reloaded!.currentChapterId).toBe(book.chapters[1].id);
    expect(reloaded!.currentPositionSec).toBeCloseTo(123.4);
    expect(reloaded!.playbackRate).toBe(1.5);
    expect(reloaded!.bookmarks).toHaveLength(1);
    expect(reloaded!.bookmarks[0].note).toBe('三体世界首次出现（关键伏笔）');
    expect(settings.theme).toBe('forest-sage');
    expect(settings.rewindStepSec).toBe(10);
    expect(settings.forwardStepSec).toBe(45);
    expect(settings.autoRewindPauseThresholdSec).toBe(90);
    expect(settings.autoRewindSec).toBe(4);
    expect(settings.sleepTimerFadeSec).toBe(12);
    expect(settings.backgroundImage).toBe('bg-sample.jpg');
    expect(settings.backgroundFadeStyle).toBe('top-fade');
    expect(settings.backgroundOpacity).toBe(0.4);
    expect(settings.backgroundBlurPx).toBe(6);
    expect(settings.backgroundGlassPanels).toBe(true);

    repo2.deleteBookmark(bm.id);
    expect(repo2.getBookById(book.id)!.bookmarks).toHaveLength(0);
    db2.close();
  });
});
