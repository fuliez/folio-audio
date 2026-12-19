import { useMemo, useState } from 'react';
import { BookOpen } from 'lucide-react';

interface BookCoverProps {
  title: string;
  author?: string;
  coverPath: string | null;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const COVER_PALETTES = [
  { bg: 'linear-gradient(150deg, #273252 0%, #151b2e 100%)', tag: '#a5b4fc' },
  { bg: 'linear-gradient(150deg, #1d3c36 0%, #10221f 100%)', tag: '#6ee7b7' },
  { bg: 'linear-gradient(150deg, #432d26 0%, #211512 100%)', tag: '#f0b887' },
  { bg: 'linear-gradient(150deg, #3b2747 0%, #1c1224 100%)', tag: '#f0abfc' },
  { bg: 'linear-gradient(150deg, #20374c 0%, #101c28 100%)', tag: '#7dd3fc' },
  { bg: 'linear-gradient(150deg, #462635 0%, #201119 100%)', tag: '#fda4af' }
];

function hashTitle(title: string): number {
  let hash = 0;
  for (let i = 0; i < title.length; i++) {
    hash = (hash * 31 + title.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function BookCover({
  title,
  author,
  coverPath,
  size = 'md',
  className = ''
}: BookCoverProps) {
  const [imgFailed, setImgFailed] = useState(false);
  const coverUrl = useMemo(
    () => (coverPath ? window.folioApi.getCoverUrl(coverPath) : null),
    [coverPath]
  );

  const palette = COVER_PALETTES[hashTitle(title) % COVER_PALETTES.length];
  const showImage = Boolean(coverUrl) && !imgFailed;

  const sizeClass =
    size === 'xs'
      ? 'w-11 h-11 rounded-lg'
      : size === 'sm'
        ? 'w-14 h-14 rounded-xl'
        : size === 'lg'
          ? 'w-44 h-44 rounded-2xl'
          : 'w-full aspect-square rounded-xl';

  return (
    <div
      className={`relative overflow-hidden shrink-0 border border-[var(--border-subtle)] select-none ${sizeClass} ${className}`}
      style={showImage ? undefined : { background: palette.bg }}
    >
      {showImage ? (
        <img
          src={coverUrl!}
          alt={title}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover"
          draggable={false}
        />
      ) : (
        <div className="relative w-full h-full flex flex-col justify-between p-3.5 text-[#f4f5f8]">
          {/* Subtle editorial hardcover spine & corner sheen */}
          <div
            className="absolute inset-y-0 left-0 w-3 pointer-events-none"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0.16) 0%, rgba(0,0,0,0.24) 65%, transparent 100%)'
            }}
          />
          <div
            className="absolute -top-10 -right-10 w-24 h-24 rounded-full opacity-20 blur-xl pointer-events-none"
            style={{ backgroundColor: palette.tag }}
          />
          {size === 'xs' || size === 'sm' ? (
            <div className="w-full h-full flex items-center justify-center">
              <BookOpen className="w-5 h-5" style={{ color: palette.tag }} />
            </div>
          ) : (
            <>
              <div
                className="flex items-center gap-1.5 text-[10px] uppercase tracking-[0.16em] pl-1.5 font-medium"
                style={{ color: palette.tag }}
              >
                <BookOpen className="w-3 h-3" />
                <span>FOLIO</span>
              </div>
              <div className="pl-1.5">
                <div
                  className={`font-semibold leading-snug line-clamp-3 ${
                    size === 'lg' ? 'text-base' : 'text-sm'
                  }`}
                >
                  {title}
                </div>
                {author && (
                  <div className="mt-1.5 text-[11px] text-white/60 truncate">{author}</div>
                )}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
