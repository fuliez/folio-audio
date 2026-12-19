import fs from 'fs';
import os from 'os';
import path from 'path';
import { afterEach, describe, expect, it } from 'vitest';
import { extractM4bChapters } from '../src/main/scanner/m4bChapters';

function makeBox(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(8 + payload.length, 0);
  header.write(type, 4, 4, 'latin1');
  return Buffer.concat([header, payload]);
}

function buildChplM4bFixture(chapters: Array<{ startSec: number; title: string }>): Buffer {
  const ftyp = makeBox('ftyp', Buffer.from('M4B \x00\x00\x00\x00M4B mp42isom', 'latin1'));
  const mdat = makeBox('mdat', Buffer.alloc(32));

  const entries = chapters.map((ch) => {
    const titleBytes = Buffer.from(ch.title, 'utf8');
    const row = Buffer.alloc(9 + titleBytes.length);
    const ticks = BigInt(Math.round(ch.startSec * 10_000_000));
    row.writeBigUInt64BE(ticks, 0);
    row.writeUInt8(titleBytes.length, 8);
    titleBytes.copy(row, 9);
    return row;
  });

  const chplHeader = Buffer.alloc(9);
  chplHeader.writeUInt8(1, 0); // version 1
  chplHeader.writeUInt8(chapters.length, 8);
  const chpl = makeBox('chpl', Buffer.concat([chplHeader, ...entries]));
  const udta = makeBox('udta', chpl);
  const moov = makeBox('moov', udta);

  return Buffer.concat([ftyp, mdat, moov]);
}

function buildQuickTimeChapM4bFixture(
  chapters: Array<{ durationSec: number; title: string }>
): Buffer {
  const timescale = 1000;
  const ftyp = makeBox('ftyp', Buffer.from('M4B \x00\x00\x00\x00M4B mp42isom', 'latin1'));

  // Build chapter text samples inside mdat
  const sampleBuffers = chapters.map((ch) => {
    const text = Buffer.from(ch.title, 'utf8');
    const sample = Buffer.alloc(2 + text.length);
    sample.writeUInt16BE(text.length, 0);
    text.copy(sample, 2);
    return sample;
  });
  const mdatDataStart = ftyp.length + 8;
  const mdat = makeBox('mdat', Buffer.concat(sampleBuffers));

  // Audio track (id=1) referencing chapter track (id=2) via tref -> chap
  const tkhd1 = Buffer.alloc(24);
  tkhd1.writeUInt32BE(1, 12); // track_ID = 1
  const chapRef = Buffer.alloc(4);
  chapRef.writeUInt32BE(2, 0);
  const audioTrak = makeBox(
    'trak',
    Buffer.concat([makeBox('tkhd', tkhd1), makeBox('tref', makeBox('chap', chapRef))])
  );

  // Chapter track (id=2)
  const tkhd2 = Buffer.alloc(24);
  tkhd2.writeUInt32BE(2, 12); // track_ID = 2

  const mdhd = Buffer.alloc(24);
  mdhd.writeUInt32BE(timescale, 12);

  // stts
  const sttsPayload = Buffer.alloc(8 + chapters.length * 8);
  sttsPayload.writeUInt32BE(chapters.length, 4);
  chapters.forEach((ch, idx) => {
    sttsPayload.writeUInt32BE(1, 8 + idx * 8);
    sttsPayload.writeUInt32BE(Math.round(ch.durationSec * timescale), 12 + idx * 8);
  });

  // stsz
  const stszPayload = Buffer.alloc(12 + sampleBuffers.length * 4);
  stszPayload.writeUInt32BE(0, 4);
  stszPayload.writeUInt32BE(sampleBuffers.length, 8);
  sampleBuffers.forEach((buf, idx) => {
    stszPayload.writeUInt32BE(buf.length, 12 + idx * 4);
  });

  // stsc (1 chunk holding all samples)
  const stscPayload = Buffer.alloc(20);
  stscPayload.writeUInt32BE(1, 4);
  stscPayload.writeUInt32BE(1, 8);
  stscPayload.writeUInt32BE(sampleBuffers.length, 12);
  stscPayload.writeUInt32BE(1, 16);

  // stco (single chunk pointing to mdat payload start)
  const stcoPayload = Buffer.alloc(12);
  stcoPayload.writeUInt32BE(1, 4);
  stcoPayload.writeUInt32BE(mdatDataStart, 8);

  const stbl = makeBox(
    'stbl',
    Buffer.concat([
      makeBox('stts', sttsPayload),
      makeBox('stsz', stszPayload),
      makeBox('stsc', stscPayload),
      makeBox('stco', stcoPayload)
    ])
  );
  const minf = makeBox('minf', stbl);
  const mdia = makeBox('mdia', Buffer.concat([makeBox('mdhd', mdhd), minf]));
  const chapTrak = makeBox('trak', Buffer.concat([makeBox('tkhd', tkhd2), mdia]));

  const moov = makeBox('moov', Buffer.concat([audioTrak, chapTrak]));
  return Buffer.concat([ftyp, mdat, moov]);
}

describe('extractM4bChapters', () => {
  const tmpFiles: string[] = [];

  afterEach(() => {
    for (const f of tmpFiles.splice(0)) {
      if (fs.existsSync(f)) fs.unlinkSync(f);
    }
  });

  it('extracts chapters from Nero chpl atom with UTF-8 Chinese titles', async () => {
    const file = path.join(os.tmpdir(), `test-chpl-${Date.now()}.m4b`);
    tmpFiles.push(file);

    fs.writeFileSync(
      file,
      buildChplM4bFixture([
        { startSec: 0, title: '序幕：红岸基地' },
        { startSec: 120, title: '第一章 科学边界' },
        { startSec: 420, title: '第二章 台球' }
      ])
    );

    const chapters = await extractM4bChapters(file, 700);
    expect(chapters).toEqual([
      { title: '序幕：红岸基地', startOffsetSec: 0, durationSec: 120 },
      { title: '第一章 科学边界', startOffsetSec: 120, durationSec: 300 },
      { title: '第二章 台球', startOffsetSec: 420, durationSec: 280 }
    ]);
  });

  it('extracts chapters from QuickTime chap text track', async () => {
    const file = path.join(os.tmpdir(), `test-qt-${Date.now()}.m4b`);
    tmpFiles.push(file);

    fs.writeFileSync(
      file,
      buildQuickTimeChapM4bFixture([
        { durationSec: 45, title: '片头预告' },
        { durationSec: 300, title: '第1章 启程' },
        { durationSec: 410, title: '第2章 迷雾' }
      ])
    );

    const chapters = await extractM4bChapters(file, 755);
    expect(chapters).toEqual([
      { title: '片头预告', startOffsetSec: 0, durationSec: 45 },
      { title: '第1章 启程', startOffsetSec: 45, durationSec: 300 },
      { title: '第2章 迷雾', startOffsetSec: 345, durationSec: 410 }
    ]);
  });
});
