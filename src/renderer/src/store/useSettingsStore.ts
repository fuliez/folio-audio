import { create } from 'zustand';
import { getThemeDefinition, normalizeThemeId, type ThemeId } from '@shared/themes';
import { DEFAULT_APP_SETTINGS, type AppSettings } from '@shared/types';

interface SettingsState {
  settings: AppSettings;
  loaded: boolean;
  loadSettings: () => Promise<void>;
  updateSettings: (patch: Partial<AppSettings>) => Promise<AppSettings>;
  setTheme: (theme: ThemeId) => Promise<void>;
  toggleLightDark: () => Promise<void>;
  importBackground: () => Promise<AppSettings | null>;
  clearBackground: () => Promise<AppSettings>;
}

function applyThemeToDom(theme: ThemeId): void {
  const normalized = normalizeThemeId(theme);
  document.documentElement.setAttribute('data-theme', normalized);
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  settings: DEFAULT_APP_SETTINGS,
  loaded: false,

  loadSettings: async () => {
    const settings = await window.folioApi.getSettings();
    applyThemeToDom(settings.theme);
    set({ settings, loaded: true });
  },

  updateSettings: async (patch) => {
    const nextTheme = normalizeThemeId(patch.theme ?? get().settings.theme);
    const optimistic = { ...get().settings, ...patch, theme: nextTheme };
    applyThemeToDom(optimistic.theme);
    set({ settings: optimistic });

    const saved = await window.folioApi.updateSettings(patch);
    applyThemeToDom(saved.theme);
    set({ settings: saved });
    return saved;
  },

  setTheme: async (theme) => {
    await get().updateSettings({ theme });
  },

  toggleLightDark: async () => {
    const currentDef = getThemeDefinition(get().settings.theme);
    const nextTheme: ThemeId = currentDef.mode === 'dark' ? 'paper-parchment' : 'obsidian-indigo';
    await get().updateSettings({ theme: nextTheme });
  },

  importBackground: async () => {
    const saved = await window.folioApi.importBackgroundDialog();
    if (saved) {
      set({ settings: saved });
    }
    return saved;
  },

  clearBackground: async () => {
    const saved = await window.folioApi.clearBackground();
    set({ settings: saved });
    return saved;
  }
}));
