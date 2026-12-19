export type ThemeId =
  | 'obsidian-indigo'
  | 'forest-sage'
  | 'espresso-gold'
  | 'rosewood-dusk'
  | 'paper-parchment'
  | 'nordic-mist';

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  englishName: string;
  description: string;
  mode: 'dark' | 'light';
  preview: {
    bg: string;
    sidebar: string;
    surface: string;
    accent: string;
    text: string;
  };
}

export const DEFAULT_THEME_ID: ThemeId = 'obsidian-indigo';

export const APP_THEMES: ThemeDefinition[] = [
  {
    id: 'obsidian-indigo',
    name: '静夜靛蓝',
    englishName: 'Midnight Indigo',
    description: '深邃蓝黑底色搭配清透靛紫高光，沉静耐看',
    mode: 'dark',
    preview: {
      bg: '#0b0e14',
      sidebar: '#10141e',
      surface: '#161c2a',
      accent: '#7c8cf8',
      text: '#edf1fa'
    }
  },
  {
    id: 'forest-sage',
    name: '松烟墨绿',
    englishName: 'Pine & Sage',
    description: '低饱和深松绿与玉兰青，如深夜林间书屋',
    mode: 'dark',
    preview: {
      bg: '#0a1210',
      sidebar: '#0f1916',
      surface: '#15231e',
      accent: '#4fd1a5',
      text: '#e8f3ef'
    }
  },
  {
    id: 'espresso-gold',
    name: '暖咖书房',
    englishName: 'Warm Espresso',
    description: '烘焙深棕与柔润香槟金，复古台灯下的纸墨暖意',
    mode: 'dark',
    preview: {
      bg: '#13100e',
      sidebar: '#191512',
      surface: '#221d18',
      accent: '#e0a96d',
      text: '#f4ede4'
    }
  },
  {
    id: 'rosewood-dusk',
    name: '暮色梅影',
    englishName: 'Velvet Dusk',
    description: '深紫暮色与雾粉玫瑰调，柔和富有氛围感',
    mode: 'dark',
    preview: {
      bg: '#110e16',
      sidebar: '#17131f',
      surface: '#1f1a2b',
      accent: '#e879a8',
      text: '#f2ecf9'
    }
  },
  {
    id: 'paper-parchment',
    name: '素笺暖纸',
    englishName: 'Warm Paper',
    description: '温润米白宣纸感与陶土赭红，白天阅读零刺眼',
    mode: 'light',
    preview: {
      bg: '#f6f3ec',
      sidebar: '#ede8de',
      surface: '#fcfaf5',
      accent: '#b85c38',
      text: '#1f1b18'
    }
  },
  {
    id: 'nordic-mist',
    name: '晴岚浅灰',
    englishName: 'Nordic Mist',
    description: '通透北欧浅灰白配克制钴蓝，现代极简明快',
    mode: 'light',
    preview: {
      bg: '#f4f6f9',
      sidebar: '#eaedf3',
      surface: '#ffffff',
      accent: '#3b6cf6',
      text: '#141923'
    }
  }
];

const VALID_THEME_IDS = new Set<string>(APP_THEMES.map((t) => t.id));

/**
 * Normalizes persisted theme values, gracefully migrating Phase 1 'dark'/'light'.
 */
export function normalizeThemeId(value: unknown): ThemeId {
  if (typeof value === 'string') {
    if (VALID_THEME_IDS.has(value)) return value as ThemeId;
    if (value === 'dark') return 'obsidian-indigo';
    if (value === 'light') return 'paper-parchment';
  }
  return DEFAULT_THEME_ID;
}

export function getThemeDefinition(id: ThemeId): ThemeDefinition {
  return APP_THEMES.find((t) => t.id === id) ?? APP_THEMES[0];
}
