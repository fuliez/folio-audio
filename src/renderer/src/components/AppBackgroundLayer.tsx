import { useEffect, useMemo } from 'react';
import type { BackgroundFadeStyle } from '@shared/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSettingsStore } from '../store/useSettingsStore';

export function buildFadeOverlayGradient(style: BackgroundFadeStyle): string {
  switch (style) {
    case 'top-fade':
      // LeagueAkari-inspired atmospheric top-down splash fade blending seamlessly into the theme base
      return [
        'linear-gradient(180deg, color-mix(in srgb, var(--bg-app) 8%, transparent) 0%, color-mix(in srgb, var(--bg-app) 40%, transparent) 38%, color-mix(in srgb, var(--bg-app) 86%, transparent) 72%, var(--bg-app) 96%)',
        'linear-gradient(90deg, color-mix(in srgb, var(--bg-app) 58%, transparent) 0%, transparent 26%, transparent 78%, color-mix(in srgb, var(--bg-app) 34%, transparent) 100%)'
      ].join(', ');
    case 'vignette':
      return 'radial-gradient(ellipse 76% 68% at 56% 30%, color-mix(in srgb, var(--bg-app) 8%, transparent) 0%, color-mix(in srgb, var(--bg-app) 56%, transparent) 60%, var(--bg-app) 100%)';
    case 'soft-veil':
    default:
      return [
        'linear-gradient(180deg, color-mix(in srgb, var(--bg-app) 38%, transparent) 0%, color-mix(in srgb, var(--bg-app) 56%, transparent) 65%, color-mix(in srgb, var(--bg-app) 82%, transparent) 100%)'
      ].join(', ');
  }
}

export function AppBackgroundLayer() {
  const { settings } = useSettingsStore();
  const { books, selectedBookId } = useLibraryStore();
  const { bookId: playingBookId } = usePlayerStore();

  const activeImageUrl = useMemo(() => {
    if (settings.backgroundUseBookCover) {
      const targetBookId = playingBookId ?? selectedBookId;
      const targetBook = books.find((b) => b.id === targetBookId);
      if (targetBook?.coverPath) {
        return window.folioApi.getCoverUrl(targetBook.coverPath);
      }
    }
    if (settings.backgroundImage) {
      return window.folioApi.getWallpaperUrl(settings.backgroundImage);
    }
    return null;
  }, [
    settings.backgroundUseBookCover,
    settings.backgroundImage,
    books,
    playingBookId,
    selectedBookId
  ]);

  const hasWallpaper = Boolean(activeImageUrl);

  useEffect(() => {
    const root = document.documentElement;
    if (hasWallpaper) {
      root.setAttribute('data-has-wallpaper', 'true');
      root.setAttribute('data-glass-panels', settings.backgroundGlassPanels ? 'true' : 'false');
    } else {
      root.removeAttribute('data-has-wallpaper');
      root.removeAttribute('data-glass-panels');
    }
  }, [hasWallpaper, settings.backgroundGlassPanels]);

  if (!activeImageUrl) {
    return null;
  }

  // Slight scale prevents soft Gaussian blur edges from exposing outer borders
  const blurScale = 1 + settings.backgroundBlurPx * 0.0045;

  return (
    <div
      aria-hidden="true"
      className="fixed inset-0 z-0 overflow-hidden pointer-events-none select-none"
    >
      {/* Layer 1: Full-bleed background image with blur & opacity */}
      <div
        className="absolute inset-0 bg-cover bg-no-repeat transition-all duration-500 ease-out"
        style={{
          backgroundImage: `url("${activeImageUrl}")`,
          backgroundPosition: 'center 22%',
          opacity: settings.backgroundOpacity,
          filter: settings.backgroundBlurPx > 0 ? `blur(${settings.backgroundBlurPx}px)` : 'none',
          transform: `scale(${blurScale})`
        }}
      />

      {/* Layer 2: Theme-matched atmospheric fade mask */}
      <div
        className="absolute inset-0 transition-all duration-500 ease-out"
        style={{
          background: buildFadeOverlayGradient(settings.backgroundFadeStyle)
        }}
      />
    </div>
  );
}
