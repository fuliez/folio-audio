import {
  Check,
  History,
  Image as ImageIcon,
  ImagePlus,
  Keyboard,
  Moon,
  Palette,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Trash2
} from 'lucide-react';
import { APP_THEMES } from '@shared/themes';
import type { BackgroundFadeStyle } from '@shared/types';
import { useLibraryStore } from '../store/useLibraryStore';
import { usePlayerStore } from '../store/usePlayerStore';
import { useSettingsStore } from '../store/useSettingsStore';
import { buildFadeOverlayGradient } from './AppBackgroundLayer';

const FADE_STYLES: Array<{
  id: BackgroundFadeStyle;
  label: string;
  desc: string;
}> = [
  { id: 'top-fade', label: '顶部渐隐 (LeagueAkari 风格)', desc: '背景图自顶部自然渐隐融入主题底色' },
  { id: 'soft-veil', label: '全局柔和淡化', desc: '全屏均匀覆以主题色调淡化薄纱' },
  { id: 'vignette', label: '边缘暗角融合', desc: '四周柔和暗化，中心保留微妙光影氛围' }
];

const SHORTCUTS = [
  { keys: 'Space', label: '播放 / 暂停' },
  { keys: '← / →', label: '快退 / 快进（按下方设定步长）' },
  { keys: 'Shift + ← / →', label: '切换上一章 / 下一章' },
  { keys: '↑ / ↓', label: '音量 +5% / -5%' },
  { keys: 'M', label: '静音 / 取消静音' },
  { keys: '[ / ]', label: '降低 / 提高倍速（步长 0.1x）' },
  { keys: 'B', label: '在当前时间点快速添加书签' },
  { keys: 'S', label: '打开 / 关闭睡眠定时器' }
];

export function SettingsView() {
  const { settings, updateSettings, setTheme, importBackground, clearBackground } =
    useSettingsStore();
  const { books, selectedBookId, showToast } = useLibraryStore();
  const { bookId: playingBookId } = usePlayerStore();

  const activeCoverBook = books.find((b) => b.id === (playingBookId ?? selectedBookId));
  const previewBgUrl = settings.backgroundUseBookCover
    ? activeCoverBook?.coverPath
      ? window.folioApi.getCoverUrl(activeCoverBook.coverPath)
      : null
    : settings.backgroundImage
      ? window.folioApi.getWallpaperUrl(settings.backgroundImage)
      : null;

  const hasBackgroundConfigured =
    Boolean(settings.backgroundImage) || settings.backgroundUseBookCover;

  const handleImportBackground = async () => {
    const saved = await importBackground();
    if (saved) {
      showToast('已导入自定义背景图并应用淡化融合效果', 'success');
    }
  };

  const handleClearBackground = async () => {
    await clearBackground();
    showToast('已清除自定义背景图', 'info');
  };

  return (
    <div className="h-full overflow-y-auto px-7 py-6">
      <div className="max-w-3xl space-y-6 pb-6">
        <header>
          <h1 className="text-xl font-semibold tracking-tight">外观与全局设置</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            所有偏好、书库进度与书签均保存在本地 SQLite 数据库中，完全离线可用。
          </p>
        </header>

        {/* Curated Multi-Theme Picker */}
        <section className="rounded-2xl p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <Palette className="w-4 h-4 text-[var(--accent)]" />
              <span>精选外观主题 (Themes)</span>
            </div>
            <span className="text-xs text-[var(--text-muted)]">4 款护眼深色 · 2 款温润浅色</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {APP_THEMES.map((theme) => {
              const active = settings.theme === theme.id;
              return (
                <button
                  key={theme.id}
                  type="button"
                  onClick={() => void setTheme(theme.id)}
                  className={`group rounded-2xl p-3 border text-left transition-all cursor-pointer ${
                    active
                      ? 'border-[var(--accent)] bg-[var(--accent-soft)] shadow-xs'
                      : 'border-[var(--border-subtle)] bg-[var(--bg-app)]/40 hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]'
                  }`}
                >
                  {/* Mini Desktop UI Preview */}
                  <div
                    className="h-16 rounded-xl overflow-hidden border flex p-1.5 gap-1.5"
                    style={{
                      backgroundColor: theme.preview.bg,
                      borderColor:
                        theme.mode === 'dark'
                          ? 'rgba(255,255,255,0.1)'
                          : 'rgba(15,23,42,0.1)'
                    }}
                  >
                    {/* Mini sidebar */}
                    <div
                      className="w-8 rounded-md p-1 flex flex-col gap-1"
                      style={{ backgroundColor: theme.preview.sidebar }}
                    >
                      <div
                        className="w-full h-2 rounded-xs"
                        style={{ backgroundColor: theme.preview.accent }}
                      />
                      <div
                        className="w-4/5 h-1 rounded-xs opacity-35"
                        style={{ backgroundColor: theme.preview.text }}
                      />
                      <div
                        className="w-3/5 h-1 rounded-xs opacity-20"
                        style={{ backgroundColor: theme.preview.text }}
                      />
                    </div>
                    {/* Mini main surface */}
                    <div className="flex-1 flex flex-col justify-between">
                      <div className="flex gap-1.5">
                        <div
                          className="w-7 h-7 rounded-md"
                          style={{ backgroundColor: theme.preview.surface }}
                        />
                        <div className="flex-1 space-y-1 pt-0.5">
                          <div
                            className="w-3/4 h-1.5 rounded-xs opacity-75"
                            style={{ backgroundColor: theme.preview.text }}
                          />
                          <div
                            className="w-1/2 h-1 rounded-xs opacity-35"
                            style={{ backgroundColor: theme.preview.text }}
                          />
                        </div>
                      </div>
                      {/* Mini player progress bar */}
                      <div
                        className="w-full h-2 rounded-full overflow-hidden"
                        style={{ backgroundColor: theme.preview.surface }}
                      >
                        <div
                          className="w-2/3 h-full rounded-full"
                          style={{ backgroundColor: theme.preview.accent }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* Theme Metadata */}
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[var(--text-primary)] truncate">
                        {theme.name}
                      </div>
                      <div className="text-[10px] text-[var(--text-muted)] truncate">
                        {theme.englishName} · {theme.mode === 'dark' ? '深色' : '浅色'}
                      </div>
                    </div>
                    {active && (
                      <span className="w-5 h-5 rounded-full bg-[var(--accent)] text-[var(--accent-foreground)] flex items-center justify-center shrink-0">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </div>
                  <p className="mt-1.5 text-[11px] text-[var(--text-secondary)] line-clamp-2 leading-relaxed">
                    {theme.description}
                  </p>
                </button>
              );
            })}
          </div>
        </section>

        {/* Custom Background Wallpaper & Atmospheric Fade (LeagueAkari-style) */}
        <section className="rounded-2xl p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <ImageIcon className="w-4 h-4 text-[var(--accent)]" />
              <span>自定义背景图与淡化融合 (Custom Wallpaper)</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void handleImportBackground()}
                className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-[var(--accent)] text-[var(--accent-foreground)] hover:bg-[var(--accent-hover)] transition-colors cursor-pointer"
              >
                <ImagePlus className="w-3.5 h-3.5" />
                <span>{settings.backgroundImage ? '更换背景图片' : '导入本地背景图'}</span>
              </button>
              {hasBackgroundConfigured && (
                <button
                  type="button"
                  onClick={() => void handleClearBackground()}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs text-[var(--danger)] hover:bg-[var(--danger-soft)] transition-colors cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>清除</span>
                </button>
              )}
            </div>
          </div>

          <p className="text-xs text-[var(--text-muted)]">
            导入图片将自动缓存至本地目录，并随所选主题底色自动生成柔和淡化渐变与毛玻璃层次，确保文字始终清晰可读。
          </p>

          {/* Live Atmospheric Preview */}
          <div className="relative h-32 rounded-2xl overflow-hidden border border-[var(--border-strong)] bg-[var(--bg-app)] flex items-end p-4">
            {previewBgUrl ? (
              <>
                <div
                  className="absolute inset-0 bg-cover bg-no-repeat transition-all duration-300"
                  style={{
                    backgroundImage: `url("${previewBgUrl}")`,
                    backgroundPosition: 'center 22%',
                    opacity: settings.backgroundOpacity,
                    filter:
                      settings.backgroundBlurPx > 0
                        ? `blur(${settings.backgroundBlurPx}px)`
                        : 'none',
                    transform: `scale(${1 + settings.backgroundBlurPx * 0.0045})`
                  }}
                />
                <div
                  className="absolute inset-0 transition-all duration-300"
                  style={{
                    background: buildFadeOverlayGradient(settings.backgroundFadeStyle)
                  }}
                />
              </>
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-xs text-[var(--text-muted)]">
                暂未设置背景图 · 点击右上角「导入本地背景图」或开启下方「跟随书籍封面」
              </div>
            )}

            <div className="relative z-10 w-full flex items-center justify-between gap-3">
              <div
                className="px-3 py-1.5 rounded-xl border border-[var(--border-subtle)] text-xs backdrop-blur-md"
                style={{
                  backgroundColor: settings.backgroundGlassPanels
                    ? 'color-mix(in srgb, var(--bg-surface) 74%, transparent)'
                    : 'var(--bg-surface)'
                }}
              >
                <span className="font-medium text-[var(--text-primary)]">实时淡化预览</span>
                <span className="ml-2 text-[var(--text-muted)] tabular-nums">
                  可见度 {Math.round(settings.backgroundOpacity * 100)}% · 模糊 {settings.backgroundBlurPx}px
                </span>
              </div>
            </div>
          </div>

          {/* Dynamic book cover ambient option */}
          <div className="flex items-center justify-between gap-4 px-3.5 py-2.5 rounded-xl bg-[var(--bg-app)]/60 border border-[var(--border-subtle)]">
            <div className="flex items-center gap-2 min-w-0">
              <Sparkles className="w-4 h-4 text-[var(--accent)] shrink-0" />
              <div className="min-w-0">
                <div className="text-xs font-medium text-[var(--text-primary)]">
                  跟随当前播放书籍封面作为氛围背景
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  开启后将自动使用当前书籍封面配合主题淡化渲染（若该书无封面则回退自定义背景图）
                </div>
              </div>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.backgroundUseBookCover}
              onClick={() =>
                void updateSettings({
                  backgroundUseBookCover: !settings.backgroundUseBookCover
                })
              }
              className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                settings.backgroundUseBookCover ? 'bg-[var(--accent)]' : 'bg-[var(--bg-elevated)]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                  settings.backgroundUseBookCover ? 'translate-x-4.5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>

          {/* Fade style pills */}
          <div className="space-y-2">
            <div className="text-xs font-medium text-[var(--text-secondary)]">淡化融合模式</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              {FADE_STYLES.map((style) => {
                const active = settings.backgroundFadeStyle === style.id;
                return (
                  <button
                    key={style.id}
                    type="button"
                    onClick={() => void updateSettings({ backgroundFadeStyle: style.id })}
                    className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                      active
                        ? 'border-[var(--accent)] bg-[var(--accent-soft)]'
                        : 'border-[var(--border-subtle)] bg-[var(--bg-app)]/45 hover:border-[var(--border-strong)]'
                    }`}
                  >
                    <div className="text-xs font-semibold text-[var(--text-primary)]">
                      {style.label}
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] mt-1 leading-snug">
                      {style.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Opacity & Blur sliders + Glass toggle */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">背景可见度</span>
                <span className="tabular-nums text-[var(--accent)] font-semibold">
                  {Math.round(settings.backgroundOpacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.05}
                max={0.85}
                step={0.01}
                value={settings.backgroundOpacity}
                onChange={(e) =>
                  void updateSettings({ backgroundOpacity: Number(e.target.value) })
                }
                className="folio-range w-full"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-medium text-[var(--text-secondary)]">背景柔和模糊</span>
                <span className="tabular-nums text-[var(--accent)] font-semibold">
                  {settings.backgroundBlurPx}px
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={24}
                step={1}
                value={settings.backgroundBlurPx}
                onChange={(e) =>
                  void updateSettings({ backgroundBlurPx: Number(e.target.value) })
                }
                className="folio-range w-full"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <span className="text-xs text-[var(--text-secondary)]">
              面板毛玻璃通透效果（让淡化背景自然透出侧栏与卡片）
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={settings.backgroundGlassPanels}
              onClick={() =>
                void updateSettings({ backgroundGlassPanels: !settings.backgroundGlassPanels })
              }
              className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer shrink-0 ${
                settings.backgroundGlassPanels ? 'bg-[var(--accent)]' : 'bg-[var(--bg-elevated)]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                  settings.backgroundGlassPanels ? 'translate-x-4.5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
        </section>

        {/* Global Intro / Outro Skip Defaults */}
        <section className="rounded-2xl p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Scissors className="w-4 h-4 text-[var(--accent)]" />
            <span>全局默认片头片尾跳过</span>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            对未启用「单书独立配置」的书籍自动生效；单书详情页可随时覆盖此设置。
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                默认跳过片头（秒）
              </span>
              <input
                type="number"
                min={0}
                max={600}
                value={settings.globalIntroSkipSec}
                onChange={(e) =>
                  void updateSettings({
                    globalIntroSkipSec: Math.max(0, Number.parseFloat(e.target.value) || 0)
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm tabular-nums bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                默认跳过片尾（秒）
              </span>
              <input
                type="number"
                min={0}
                max={600}
                value={settings.globalOutroSkipSec}
                onChange={(e) =>
                  void updateSettings({
                    globalOutroSkipSec: Math.max(0, Number.parseFloat(e.target.value) || 0)
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm tabular-nums bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>
        </section>

        {/* Pause Auto-Rewind & Sleep Timer Fade */}
        <section className="rounded-2xl p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-sm font-semibold">
              <History className="w-4 h-4 text-[var(--accent)]" />
              <span>暂停后自动回退（Smart Resume）</span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={settings.autoRewindEnabled}
              onClick={() =>
                void updateSettings({ autoRewindEnabled: !settings.autoRewindEnabled })
              }
              className={`relative w-10 h-5.5 rounded-full transition-colors cursor-pointer ${
                settings.autoRewindEnabled ? 'bg-[var(--accent)]' : 'bg-[var(--bg-elevated)]'
              }`}
            >
              <span
                className={`absolute top-0.5 left-0.5 w-4.5 h-4.5 rounded-full bg-white shadow-xs transition-transform ${
                  settings.autoRewindEnabled ? 'translate-x-4.5' : 'translate-x-0'
                }`}
              />
            </button>
          </div>
          <p className="text-xs text-[var(--text-muted)]">
            暂停或关闭软件超过设定时间后恢复播放，自动向前回退数秒，帮助你自然衔接上下文。
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                触发暂停时长（秒）
              </span>
              <input
                type="number"
                min={5}
                max={3600}
                disabled={!settings.autoRewindEnabled}
                value={settings.autoRewindPauseThresholdSec}
                onChange={(e) =>
                  void updateSettings({
                    autoRewindPauseThresholdSec: Math.max(
                      5,
                      Number.parseInt(e.target.value, 10) || 60
                    )
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm tabular-nums bg-[var(--bg-app)] border border-[var(--border-strong)] disabled:opacity-50 focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                自动回退秒数（秒）
              </span>
              <input
                type="number"
                min={1}
                max={60}
                disabled={!settings.autoRewindEnabled}
                value={settings.autoRewindSec}
                onChange={(e) =>
                  void updateSettings({
                    autoRewindSec: Math.max(1, Number.parseInt(e.target.value, 10) || 5)
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm tabular-nums bg-[var(--bg-app)] border border-[var(--border-strong)] disabled:opacity-50 focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="flex items-center gap-1 text-xs font-medium text-[var(--text-secondary)]">
                <Moon className="w-3 h-3 text-[var(--accent)]" />
                <span>睡眠定时渐弱（秒）</span>
              </span>
              <input
                type="number"
                min={0}
                max={30}
                value={settings.sleepTimerFadeSec}
                onChange={(e) =>
                  void updateSettings({
                    sleepTimerFadeSec: Math.max(
                      0,
                      Math.min(30, Number.parseInt(e.target.value, 10) || 0)
                    )
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm tabular-nums bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>
        </section>

        {/* Playback Controls */}
        <section className="rounded-2xl p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-4">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Sliders className="w-4 h-4 text-[var(--accent)]" />
            <span>快进快退步长与默认倍速</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                后退步长（秒）
              </span>
              <input
                type="number"
                min={1}
                max={300}
                value={settings.rewindStepSec}
                onChange={(e) =>
                  void updateSettings({
                    rewindStepSec: Math.max(1, Number.parseInt(e.target.value, 10) || 15)
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm tabular-nums bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                前进步长（秒）
              </span>
              <input
                type="number"
                min={1}
                max={300}
                value={settings.forwardStepSec}
                onChange={(e) =>
                  void updateSettings({
                    forwardStepSec: Math.max(1, Number.parseInt(e.target.value, 10) || 30)
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm tabular-nums bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>

            <label className="block space-y-1.5">
              <span className="text-xs font-medium text-[var(--text-secondary)]">
                新书默认倍速
              </span>
              <input
                type="number"
                min={0.5}
                max={3.0}
                step={0.1}
                value={settings.defaultPlaybackRate}
                onChange={(e) =>
                  void updateSettings({
                    defaultPlaybackRate: Number.parseFloat(e.target.value) || 1.0
                  })
                }
                className="w-full px-3 py-2 rounded-xl text-sm tabular-nums bg-[var(--bg-app)] border border-[var(--border-strong)] focus:outline-none focus:border-[var(--accent)]"
              />
            </label>
          </div>

          <div className="pt-1 flex justify-end">
            <button
              type="button"
              onClick={() =>
                void updateSettings({
                  rewindStepSec: 15,
                  forwardStepSec: 30,
                  defaultPlaybackRate: 1.0,
                  globalIntroSkipSec: 0,
                  globalOutroSkipSec: 0,
                  autoRewindEnabled: true,
                  autoRewindPauseThresholdSec: 60,
                  autoRewindSec: 5,
                  sleepTimerFadeSec: 10
                })
              }
              className="flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>恢复默认播放参数</span>
            </button>
          </div>
        </section>

        {/* Keyboard Shortcuts Legend */}
        <section className="rounded-2xl p-5 bg-[var(--bg-surface)] border border-[var(--border-subtle)] space-y-3">
          <div className="flex items-center gap-2 text-sm font-semibold">
            <Keyboard className="w-4 h-4 text-[var(--accent)]" />
            <span>全局键盘快捷键</span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {SHORTCUTS.map((item) => (
              <div
                key={item.keys}
                className="px-3 py-2 rounded-xl bg-[var(--bg-app)]/60 border border-[var(--border-subtle)] flex items-center justify-between gap-2 text-xs"
              >
                <span className="text-[var(--text-secondary)]">{item.label}</span>
                <kbd className="px-2 py-0.5 rounded-md bg-[var(--bg-elevated)] border border-[var(--border-strong)] text-[11px] font-mono text-[var(--text-primary)] shrink-0">
                  {item.keys}
                </kbd>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
