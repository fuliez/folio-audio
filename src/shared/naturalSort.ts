const ZH_DIGITS: Record<string, number> = {
  零: 0,
  〇: 0,
  一: 1,
  二: 2,
  两: 2,
  三: 3,
  四: 4,
  五: 5,
  六: 6,
  七: 7,
  八: 8,
  九: 9
};

const ZH_SMALL_UNITS: Record<string, number> = {
  十: 10,
  百: 100,
  千: 1000
};

/**
 * Parses common Chinese chapter numerals (e.g. "一", "十", "十二", "一百零五", "两千零三")
 * into non-negative integers. Returns null if the token is not a valid numeral.
 */
export function parseChineseNumeral(input: string): number | null {
  if (!input || !/^[零〇一二两三四五六七八九十百千万]+$/.test(input)) {
    return null;
  }

  // Handle pure positional digits like "二零二四" or "一零五"
  if (!/[十百千万]/.test(input)) {
    let val = 0;
    for (const ch of input) {
      const digit = ZH_DIGITS[ch];
      if (digit === undefined) return null;
      val = val * 10 + digit;
    }
    return val;
  }

  let total = 0;
  let section = 0;
  let currentDigit = 0;
  let hasDigit = false;

  for (const ch of input) {
    if (ch in ZH_DIGITS) {
      currentDigit = ZH_DIGITS[ch];
      hasDigit = true;
    } else if (ch in ZH_SMALL_UNITS) {
      const unit = ZH_SMALL_UNITS[ch];
      const multiplier = hasDigit ? currentDigit : 1;
      section += multiplier * unit;
      currentDigit = 0;
      hasDigit = false;
    } else if (ch === '万') {
      section += hasDigit ? currentDigit : 0;
      total += (section === 0 ? 1 : section) * 10000;
      section = 0;
      currentDigit = 0;
      hasDigit = false;
    } else {
      return null;
    }
  }

  if (hasDigit) {
    section += currentDigit;
  }

  return total + section;
}

const CHAPTER_ZH_PATTERN =
  /(第|卷|集|回|部|篇|节|话|讲|幕)([零〇一二两三四五六七八九十百千万]+)([章回节集卷部篇话讲幕\s._\-：:、]|$)/g;

const LEADING_ZH_PATTERN = /^([零〇一二两三四五六七八九十百千万]+)([\s._、，：:\-])/;

/**
 * Normalizes Chinese numerals in chapter markers to Arabic numerals so Intl.Collator
 * sorts "第二章" before "第十章" and "第2章" before "第10章" consistently.
 */
export function normalizeChineseChapterNumbers(text: string): string {
  let normalized = text.replace(
    CHAPTER_ZH_PATTERN,
    (match, prefix: string, numeral: string, suffix: string) => {
      const parsed = parseChineseNumeral(numeral);
      return parsed === null ? match : `${prefix}${parsed}${suffix}`;
    }
  );

  normalized = normalized.replace(
    LEADING_ZH_PATTERN,
    (match, numeral: string, suffix: string) => {
      const parsed = parseChineseNumeral(numeral);
      return parsed === null ? match : `${parsed}${suffix}`;
    }
  );

  return normalized;
}

const naturalCollator = new Intl.Collator('zh-CN', {
  numeric: true,
  sensitivity: 'base'
});

/**
 * Natural string comparator suitable for audiobook filenames and chapter titles.
 */
export function naturalCompare(a: string, b: string): number {
  const normA = normalizeChineseChapterNumbers(a);
  const normB = normalizeChineseChapterNumbers(b);
  const primary = naturalCollator.compare(normA, normB);
  if (primary !== 0) {
    return primary;
  }
  // Stable deterministic tie-breaker on original strings
  return naturalCollator.compare(a, b);
}

/**
 * Compares relative file paths segment by segment using natural sort so
 * nested disc/part folders (e.g. "CD2/01.mp3" vs "CD10/01.mp3") stay ordered.
 */
export function naturalComparePaths(a: string, b: string): number {
  const segA = a.replace(/\\/g, '/').split('/');
  const segB = b.replace(/\\/g, '/').split('/');
  const len = Math.min(segA.length, segB.length);

  for (let i = 0; i < len; i++) {
    const cmp = naturalCompare(segA[i], segB[i]);
    if (cmp !== 0) return cmp;
  }

  return segA.length - segB.length;
}

export function naturalSortStrings(items: string[]): string[] {
  return [...items].sort(naturalCompare);
}
