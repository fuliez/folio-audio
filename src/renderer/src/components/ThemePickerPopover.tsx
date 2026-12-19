import { useEffect, useRef, useState } from 'react';
import { Check, Palette } from 'lucide-react';
import { APP_THEMES, getThemeDefinition } from '@shared/themes';
import { useSettingsStore } from '../store/useSettingsStore';

export function ThemePickerPopover() {
  const { settings, setTheme } = useSettingsStore();
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement | null>(null);
  const current = getThemeDefinition(settings.theme);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (boxRef.current && !boxRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const darkThemes = APP_THEMES.filter((t) => t.mode === 'dark');
  const lightThemes = APP_THEMES.filter((t) => t.mode === 'light');

  return (
    <div className="relative" ref={boxRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        title={`切换外观主题（当前：${current.name}）`}
        className="flex items-center gap-1.5 px-2 py-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)] transition-colors cursor-pointer"
      >
        <span
          className="w-2.5 h-2.5 rounded-full ring-2 ring-[var(--border-strong)]"
          style={{ backgroundColor: current.preview.accent }}
        />
        <Palette className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          className="absolute left-0 top-10 w-64 p-3 rounded-2xl border border-[var(--border-strong)] z-50 backdrop-blur-xl"
          style={{
            backgroundColor: 'color-mix(in srgb, var(--raw-surface) 94%, transparent)',
            boxShadow: 'var(--shadow-soft)'
          }}
        >
          <div className="px-1 pb-2 text-xs font-semibold text-[var(--text-primary)]">
            外观主题 (Theme)
          </div>

          <div className="space-y-3">
            <div>
              <div className="px-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                深色主题 (Dark)
              </div>
              <div className="space-y-1">
                {darkThemes.map((theme) => {
                  const active = settings.theme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        void setTheme(theme.id);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                          : 'hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-5 h-5 rounded-md border border-white/15 shrink-0 flex items-center justify-center"
                          style={{ backgroundColor: theme.preview.bg }}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: theme.preview.accent }}
                          />
                        </span>
                        <span className="truncate text-xs">
                          {theme.name}
                          <span className="ml-1.5 text-[10px] text-[var(--text-muted)] font-normal">
                            {theme.englishName}
                          </span>
                        </span>
                      </span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="px-1 pb-1.5 text-[10px] font-medium uppercase tracking-wider text-[var(--text-muted)]">
                浅色主题 (Light)
              </div>
              <div className="space-y-1">
                {lightThemes.map((theme) => {
                  const active = settings.theme === theme.id;
                  return (
                    <button
                      key={theme.id}
                      type="button"
                      onClick={() => {
                        void setTheme(theme.id);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-left transition-colors cursor-pointer ${
                        active
                          ? 'bg-[var(--accent-soft)] text-[var(--accent)] font-medium'
                          : 'hover:bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="w-5 h-5 rounded-md border border-black/15 shrink-0 flex items-center justify-center"
                          style={{ backgroundColor: theme.preview.bg }}
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full"
                            style={{ backgroundColor: theme.preview.accent }}
                          />
                        </span>
                        <span className="truncate text-xs">
                          {theme.name}
                          <span className="ml-1.5 text-[10px] text-[var(--text-muted)] font-normal">
                            {theme.englishName}
                          </span>
                        </span>
                      </span>
                      {active && <Check className="w-3.5 h-3.5 shrink-0" />}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
