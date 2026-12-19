import fs from 'fs';
import type { EmbeddedChapterInfo } from './bookImporter';

interface Mp4Box {
  type: string;
  start: number;
  dataStart: number;
  end: number;
}

const MAX_MOOV_BYTES = 64 * 1024 * 1024; // 64 MB safety ceiling

function readFourCC(buf: Buffer, offset: number): string {
  return buf.toString('latin1', offset, offset + 4);
}

function readUInt64BEAsNumber(buf: Buffer, offset: number): number {
  const hi = buf.readUInt32BE(offset);
  const lo = buf.readUInt32BE(offset + 4);
  return hi * 4294967296 + lo;
}

function iterateBoxes(buf: Buffer, start: number, end: number): Mp4Box[] {
  const boxes: Mp4Box[] = [];
  let cursor = start;

  while (cursor + 8 <= end) {
    const size32 = buf.readUInt32BE(cursor);
    const type = readFourCC(buf, cursor + 4);
    let headerSize = 8;
    let boxSize = size32;

    if (size32 === 1) {
      if (cursor + 16 > end) break;
      boxSize = readUInt64BEAsNumber(buf, cursor + 8);
      headerSize = 16;
    } else if (size32 === 0) {
      boxSize = end - cursor;
    }

    if (boxSize < headerSize || cursor + boxSize > end) {
      break;
    }

    boxes.push({
      type,
      start: cursor,
      dataStart: cursor + headerSize,
      end: cursor + boxSize
    });

    cursor += boxSize;
  }

  return boxes;
}

function findChildBox(buf: Buffer, parent: Mp4Box, type: string): Mp4Box | null {
  const children = iterateBoxes(buf, parent.dataStart, parent.end);
  return children.find((b) => b.type === type) ?? null;
}

function findChildBoxes(buf: Buffer, parent: Mp4Box, type: string): Mp4Box[] {
  return iterateBoxes(buf, parent.dataStart, parent.end).filter((b) => b.type === type);
}

function decodeChapterText(raw: Buffer): string {
  if (raw.length === 0) return '';
  // UTF-16BE BOM
  if (raw.length >= 2 && raw[0] === 0xfe && raw[1] === 0xff) {
    const swapped = Buffer.alloc(raw.length - 2);
    for (let i = 2; i + 1 < raw.length; i += 2) {
      swapped[i - 2] = raw[i + 1];
      swapped[i - 1] = raw[i];
    }
    return swapped.toString('utf16le').replace(/\0+$/g, '').trim();
  }
  // UTF-16LE BOM
  if (raw.length >= 2 && raw[0] === 0xff && raw[1] === 0xfe) {
    return raw.subarray(2).toString('utf16le').replace(/\0+$/g, '').trim();
  }
  return raw.toString('utf8').replace(/\0+$/g, '').trim();
}

/**
 * Parses Nero-style `chpl` box inside `moov -> udta -> chpl`.
 */
export function parseChplBox(
  moovBuf: Buffer,
  chpl: Mp4Box,
  totalDurationSec: number
): EmbeddedChapterInfo[] {
  const base = chpl.dataStart;
  if (chpl.end - base < 9) return [];

  const version = moovBuf.readUInt8(base);
  let cursor: number;
  let count: number;

  if (version === 1) {
    // FullBox (4) + reserved (4) + entry_count (1)
    cursor = base + 9;
    count = moovBuf.readUInt8(base + 8);
  } else {
    // Version 0: FullBox (4) + entry_count (1)
    cursor = base + 5;
    count = moovBuf.readUInt8(base + 4);
  }

  const rawEntries: Array<{ startSec: number; title: string }> = [];
  for (let i = 0; i < count; i++) {
    if (cursor + 9 > chpl.end) break;
    const ticks100ns = readUInt64BEAsNumber(moovBuf, cursor);
    const titleLen = moovBuf.readUInt8(cursor + 8);
    cursor += 9;
    if (cursor + titleLen > chpl.end) break;
    const title = decodeChapterText(moovBuf.subarray(cursor, cursor + titleLen));
    cursor += titleLen;

    rawEntries.push({
      startSec: ticks100ns / 10_000_000,
      title: title || `第 ${i + 1} 章`
    });
  }

  rawEntries.sort((a, b) => a.startSec - b.startSec);

  const chapters: EmbeddedChapterInfo[] = [];
  for (let i = 0; i < rawEntries.length; i++) {
    const startOffsetSec = Math.max(0, rawEntries[i].startSec);
    const nextStart =
      i + 1 < rawEntries.length ? rawEntries[i + 1].startSec : Math.max(startOffsetSec, totalDurationSec);
    const durationSec = Math.max(0, nextStart - startOffsetSec);
    if (durationSec <= 0.05 && i === rawEntries.length - 1 && chapters.length > 0) {
      continue;
    }
    chapters.push({
      title: rawEntries[i].title,
      startOffsetSec,
      durationSec
    });
  }

  return chapters;
}

function parseTrackId(buf: Buffer, trak: Mp4Box): number | null {
  const tkhd = findChildBox(buf, trak, 'tkhd');
  if (!tkhd || tkhd.end - tkhd.dataStart < 20) return null;
  const version = buf.readUInt8(tkhd.dataStart);
  const trackIdOffset = version === 1 ? tkhd.dataStart + 20 : tkhd.dataStart + 12;
  if (trackIdOffset + 4 > tkhd.end) return null;
  return buf.readUInt32BE(trackIdOffset);
}

function parseChapReferenceTrackId(buf: Buffer, trak: Mp4Box): number | null {
  const tref = findChildBox(buf, trak, 'tref');
  if (!tref) return null;
  const chap = findChildBox(buf, tref, 'chap');
  if (!chap || chap.end - chap.dataStart < 4) return null;
  return buf.readUInt32BE(chap.dataStart);
}

function parseTimescale(buf: Buffer, mdia: Mp4Box): number | null {
  const mdhd = findChildBox(buf, mdia, 'mdhd');
  if (!mdhd || mdhd.end - mdhd.dataStart < 20) return null;
  const version = buf.readUInt8(mdhd.dataStart);
  const offset = version === 1 ? mdhd.dataStart + 20 : mdhd.dataStart + 12;
  if (offset + 4 > mdhd.end) return null;
  const timescale = buf.readUInt32BE(offset);
  return timescale > 0 ? timescale : null;
}

function parseSttsDurations(buf: Buffer, stbl: Mp4Box): number[] {
  const stts = findChildBox(buf, stbl, 'stts');
  if (!stts || stts.end - stts.dataStart < 8) return [];
  const entryCount = buf.readUInt32BE(stts.dataStart + 4);
  const deltas: number[] = [];
  let cursor = stts.dataStart + 8;

  for (let i = 0; i < entryCount && cursor + 8 <= stts.end; i++) {
    const sampleCount = buf.readUInt32BE(cursor);
    const sampleDelta = buf.readUInt32BE(cursor + 4);
    cursor += 8;
    for (let j = 0; j < sampleCount && deltas.length < 10000; j++) {
      deltas.push(sampleDelta);
    }
  }
  return deltas;
}

function parseStszSizes(buf: Buffer, stbl: Mp4Box): number[] {
  const stsz = findChildBox(buf, stbl, 'stsz');
  if (!stsz || stsz.end - stsz.dataStart < 12) return [];
  const uniformSize = buf.readUInt32BE(stsz.dataStart + 4);
  const sampleCount = buf.readUInt32BE(stsz.dataStart + 8);
  const sizes: number[] = [];

  if (uniformSize > 0) {
    for (let i = 0; i < Math.min(sampleCount, 10000); i++) {
      sizes.push(uniformSize);
    }
    return sizes;
  }

  let cursor = stsz.dataStart + 12;
  for (let i = 0; i < sampleCount && cursor + 4 <= stsz.end; i++) {
    sizes.push(buf.readUInt32BE(cursor));
    cursor += 4;
  }
  return sizes;
}

function parseChunkOffsets(buf: Buffer, stbl: Mp4Box): number[] {
  const stco = findChildBox(buf, stbl, 'stco');
  if (stco && stco.end - stco.dataStart >= 8) {
    const count = buf.readUInt32BE(stco.dataStart + 4);
    const offsets: number[] = [];
    let cursor = stco.dataStart + 8;
    for (let i = 0; i < count && cursor + 4 <= stco.end; i++) {
      offsets.push(buf.readUInt32BE(cursor));
      cursor += 4;
    }
    return offsets;
  }

  const co64 = findChildBox(buf, stbl, 'co64');
  if (co64 && co64.end - co64.dataStart >= 8) {
    const count = buf.readUInt32BE(co64.dataStart + 4);
    const offsets: number[] = [];
    let cursor = co64.dataStart + 8;
    for (let i = 0; i < count && cursor + 8 <= co64.end; i++) {
      offsets.push(readUInt64BEAsNumber(buf, cursor));
      cursor += 8;
    }
    return offsets;
  }

  return [];
}

function parseStsc(
  buf: Buffer,
  stbl: Mp4Box
): Array<{ firstChunk: number; samplesPerChunk: number }> {
  const stsc = findChildBox(buf, stbl, 'stsc');
  if (!stsc || stsc.end - stsc.dataStart < 8) return [];
  const count = buf.readUInt32BE(stsc.dataStart + 4);
  const entries: Array<{ firstChunk: number; samplesPerChunk: number }> = [];
  let cursor = stsc.dataStart + 8;

  for (let i = 0; i < count && cursor + 12 <= stsc.end; i++) {
    entries.push({
      firstChunk: buf.readUInt32BE(cursor),
      samplesPerChunk: buf.readUInt32BE(cursor + 4)
    });
    cursor += 12;
  }
  return entries;
}

function computeSampleOffsets(
  sampleSizes: number[],
  chunkOffsets: number[],
  stscEntries: Array<{ firstChunk: number; samplesPerChunk: number }>
): number[] {
  if (chunkOffsets.length === 0 || sampleSizes.length === 0) return [];
  if (stscEntries.length === 0) {
    return chunkOffsets.slice(0, sampleSizes.length);
  }

  const sampleOffsets: number[] = [];
  let sampleIdx = 0;

  for (let chunkIdx = 0; chunkIdx < chunkOffsets.length && sampleIdx < sampleSizes.length; chunkIdx++) {
    const chunkNumber = chunkIdx + 1; // 1-based
    let samplesInChunk = 1;
    for (let e = stscEntries.length - 1; e >= 0; e--) {
      if (chunkNumber >= stscEntries[e].firstChunk) {
        samplesInChunk = stscEntries[e].samplesPerChunk;
        break;
      }
    }

    let byteOffset = chunkOffsets[chunkIdx];
    for (let s = 0; s < samplesInChunk && sampleIdx < sampleSizes.length; s++) {
      sampleOffsets.push(byteOffset);
      byteOffset += sampleSizes[sampleIdx];
      sampleIdx++;
    }
  }

  return sampleOffsets;
}

async function parseQuickTimeChapTrack(
  fh: fs.promises.FileHandle,
  moovBuf: Buffer,
  moovBox: Mp4Box
): Promise<EmbeddedChapterInfo[]> {
  const traks = findChildBoxes(moovBuf, moovBox, 'trak');
  let chapTrackId: number | null = null;

  for (const trak of traks) {
    const refId = parseChapReferenceTrackId(moovBuf, trak);
    if (refId !== null) {
      chapTrackId = refId;
      break;
    }
  }

  if (chapTrackId === null) return [];

  const chapTrak = traks.find((t) => parseTrackId(moovBuf, t) === chapTrackId);
  if (!chapTrak) return [];

  const mdia = findChildBox(moovBuf, chapTrak, 'mdia');
  if (!mdia) return [];

  const timescale = parseTimescale(moovBuf, mdia);
  if (!timescale) return [];

  const minf = findChildBox(moovBuf, mdia, 'minf');
  if (!minf) return [];

  const stbl = findChildBox(moovBuf, minf, 'stbl');
  if (!stbl) return [];

  const deltas = parseSttsDurations(moovBuf, stbl);
  const sizes = parseStszSizes(moovBuf, stbl);
  const chunkOffsets = parseChunkOffsets(moovBuf, stbl);
  const stsc = parseStsc(moovBuf, stbl);
  const sampleOffsets = computeSampleOffsets(sizes, chunkOffsets, stsc);

  const count = Math.min(deltas.length, sizes.length, sampleOffsets.length);
  if (count === 0) return [];

  const chapters: EmbeddedChapterInfo[] = [];
  let elapsedTicks = 0;

  for (let i = 0; i < count; i++) {
    const sampleSize = sizes[i];
    const sampleOffset = sampleOffsets[i];
    const durationSec = deltas[i] / timescale;
    const startOffsetSec = elapsedTicks / timescale;
    elapsedTicks += deltas[i];

    let title = `第 ${i + 1} 章`;
    if (sampleSize >= 2 && sampleSize <= 65536) {
      const sampleBuf = Buffer.alloc(sampleSize);
      const { bytesRead } = await fh.read(sampleBuf, 0, sampleSize, sampleOffset);
      if (bytesRead >= 2) {
        const textLen = sampleBuf.readUInt16BE(0);
        if (textLen > 0 && 2 + textLen <= bytesRead) {
          const decoded = decodeChapterText(sampleBuf.subarray(2, 2 + textLen));
          if (decoded) title = decoded;
        }
      }
    }

    if (durationSec > 0.05 || count === 1) {
      chapters.push({ title, startOffsetSec, durationSec });
    }
  }

  return chapters;
}

/**
 * Extracts embedded chapters from an MP4/M4B/M4A file without loading the full
 * media payload into memory. Supports both QuickTime `chap` text tracks and Nero `chpl` atoms.
 */
export async function extractM4bChapters(
  filePath: string,
  totalDurationSec: number
): Promise<EmbeddedChapterInfo[]> {
  let fh: fs.promises.FileHandle | null = null;
  try {
    fh = await fs.promises.open(filePath, 'r');
    const stat = await fh.stat();
    const fileSize = stat.size;
    if (fileSize < 16) return [];

    // Locate top-level `moov` box by scanning only box headers
    let offset = 0;
    let moovOffset = -1;
    let moovSize = 0;
    const header = Buffer.alloc(16);

    while (offset + 8 <= fileSize) {
      const { bytesRead } = await fh.read(header, 0, 16, offset);
      if (bytesRead < 8) break;

      const size32 = header.readUInt32BE(0);
      const type = readFourCC(header, 4);
      let boxSize = size32;
      let headerSize = 8;

      if (size32 === 1) {
        if (bytesRead < 16) break;
        boxSize = readUInt64BEAsNumber(header, 8);
        headerSize = 16;
      } else if (size32 === 0) {
        boxSize = fileSize - offset;
      }

      if (boxSize < headerSize) break;

      if (type === 'moov') {
        moovOffset = offset;
        moovSize = boxSize;
        break;
      }

      offset += boxSize;
    }

    if (moovOffset < 0 || moovSize < 8 || moovSize > MAX_MOOV_BYTES) {
      return [];
    }

    const moovBuf = Buffer.alloc(moovSize);
    await fh.read(moovBuf, 0, moovSize, moovOffset);

    const moovHeaderSize = moovBuf.readUInt32BE(0) === 1 ? 16 : 8;
    const moovBox: Mp4Box = {
      type: 'moov',
      start: 0,
      dataStart: moovHeaderSize,
      end: moovSize
    };

    // 1. Prefer QuickTime `chap` chapter track (Apple Books / Audible / FFmpeg)
    const qtChapters = await parseQuickTimeChapTrack(fh, moovBuf, moovBox);
    if (qtChapters.length > 0) {
      return qtChapters;
    }

    // 2. Fallback to Nero `moov -> udta -> chpl`
    const udta = findChildBox(moovBuf, moovBox, 'udta');
    if (udta) {
      const chpl = findChildBox(moovBuf, udta, 'chpl');
      if (chpl) {
        return parseChplBox(moovBuf, chpl, totalDurationSec);
      }
    }

    return [];
  } catch {
    return [];
  } finally {
    await fh?.close().catch(() => undefined);
  }
}
