import fs from 'fs';
import path from 'path';
import { Readable } from 'stream';
import { protocol } from 'electron';

export const MEDIA_SCHEME = 'audiobook-media';

const MIME_BY_EXT: Record<string, string> = {
  '.mp3': 'audio/mpeg',
  '.m4b': 'audio/mp4',
  '.m4a': 'audio/mp4',
  '.aac': 'audio/aac',
  '.flac': 'audio/flac',
  '.ogg': 'audio/ogg',
  '.opus': 'audio/opus',
  '.wav': 'audio/wav',
  '.webm': 'audio/webm',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.avif': 'image/avif'
};

export function registerMediaSchemePrivileges(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: MEDIA_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        stream: true,
        bypassCSP: true
      }
    }
  ]);
}

function getMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  return MIME_BY_EXT[ext] ?? 'application/octet-stream';
}

function parseRangeHeader(
  rangeHeader: string,
  fileSize: number
): { start: number; end: number } | null {
  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;

  const [, startStr, endStr] = match;
  let start: number;
  let end: number;

  if (startStr === '' && endStr !== '') {
    // Suffix byte range: bytes=-500
    const suffixLength = Number.parseInt(endStr, 10);
    if (!Number.isFinite(suffixLength) || suffixLength <= 0) return null;
    start = Math.max(0, fileSize - suffixLength);
    end = fileSize - 1;
  } else {
    start = startStr === '' ? 0 : Number.parseInt(startStr, 10);
    end = endStr === '' ? fileSize - 1 : Number.parseInt(endStr, 10);
  }

  if (
    !Number.isFinite(start) ||
    !Number.isFinite(end) ||
    start < 0 ||
    start >= fileSize ||
    end < start
  ) {
    return null;
  }

  return { start, end: Math.min(end, fileSize - 1) };
}

export function registerMediaProtocolHandler(options: {
  coversDir: string;
  wallpapersDir: string;
  isAudioPathAllowed: (filePath: string) => boolean;
}): void {
  const { coversDir, wallpapersDir, isAudioPathAllowed } = options;

  protocol.handle(MEDIA_SCHEME, async (request) => {
    try {
      const url = new URL(request.url);

      if (url.hostname === 'cover' || url.hostname === 'wallpaper') {
        const baseDir = url.hostname === 'cover' ? coversDir : wallpapersDir;
        const rawName = decodeURIComponent(url.pathname.replace(/^\/+/, ''));
        const safeName = path.basename(rawName);
        if (!safeName || safeName !== rawName) {
          return new Response('Forbidden', { status: 403 });
        }

        const assetFile = path.join(baseDir, safeName);
        if (!fs.existsSync(assetFile)) {
          return new Response('Not Found', { status: 404 });
        }

        const data = await fs.promises.readFile(assetFile);
        return new Response(data, {
          status: 200,
          headers: {
            'Content-Type': getMimeType(assetFile),
            'Content-Length': String(data.byteLength),
            'Cache-Control': 'public, max-age=31536000, immutable'
          }
        });
      }

      if (url.hostname === 'audio') {
        const filePath = url.searchParams.get('path');
        if (!filePath || !isAudioPathAllowed(filePath)) {
          return new Response('Forbidden', { status: 403 });
        }

        let stat: fs.Stats;
        try {
          stat = await fs.promises.stat(filePath);
        } catch {
          return new Response('Not Found', { status: 404 });
        }

        if (!stat.isFile()) {
          return new Response('Not Found', { status: 404 });
        }

        const fileSize = stat.size;
        const mimeType = getMimeType(filePath);
        const rangeHeader = request.headers.get('range');

        if (request.method === 'HEAD') {
          return new Response(null, {
            status: 200,
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(fileSize),
              'Accept-Ranges': 'bytes'
            }
          });
        }

        if (rangeHeader) {
          const parsed = parseRangeHeader(rangeHeader, fileSize);
          if (!parsed) {
            return new Response('Range Not Satisfiable', {
              status: 416,
              headers: {
                'Content-Range': `bytes */${fileSize}`
              }
            });
          }

          const { start, end } = parsed;
          const chunkLength = end - start + 1;
          const stream = fs.createReadStream(filePath, { start, end });
          const webStream = Readable.toWeb(stream) as ReadableStream<Uint8Array>;

          return new Response(webStream, {
            status: 206,
            headers: {
              'Content-Type': mimeType,
              'Content-Length': String(chunkLength),
              'Content-Range': `bytes ${start}-${end}/${fileSize}`,
              'Accept-Ranges': 'bytes'
            }
          });
        }

        const stream = fs.createReadStream(filePath);
        const webStream = Readable.toWeb(stream) as ReadableStream<Uint8Array>;
        return new Response(webStream, {
          status: 200,
          headers: {
            'Content-Type': mimeType,
            'Content-Length': String(fileSize),
            'Accept-Ranges': 'bytes'
          }
        });
      }

      return new Response('Not Found', { status: 404 });
    } catch (err) {
      console.error('[MediaProtocol] Error serving request:', err);
      return new Response('Internal Server Error', { status: 500 });
    }
  });
}
