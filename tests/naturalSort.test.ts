import { describe, expect, it } from 'vitest';
import {
  naturalComparePaths,
  naturalSortStrings,
  parseChineseNumeral
} from '@shared/naturalSort';

describe('naturalSort', () => {
  it('sorts Arabic chapter numbers naturally (第2章 before 第10章)', () => {
    const input = ['第10章 终局.mp3', '第2章 科学边界.mp3', '第1章 疯狂年代.mp3', '第100章 尾声.mp3'];
    expect(naturalSortStrings(input)).toEqual([
      '第1章 疯狂年代.mp3',
      '第2章 科学边界.mp3',
      '第10章 终局.mp3',
      '第100章 尾声.mp3'
    ]);
  });

  it('parses Chinese numerals accurately', () => {
    expect(parseChineseNumeral('一')).toBe(1);
    expect(parseChineseNumeral('十')).toBe(10);
    expect(parseChineseNumeral('十二')).toBe(12);
    expect(parseChineseNumeral('二十')).toBe(20);
    expect(parseChineseNumeral('一百零五')).toBe(105);
    expect(parseChineseNumeral('两千零三')).toBe(2003);
  });

  it('sorts Chinese chapter titles naturally (第二章 before 第十章)', () => {
    const input = ['第十章.mp3', '第二章.mp3', '第一章.mp3', '第十二章.mp3', '第一百章.mp3'];
    expect(naturalSortStrings(input)).toEqual([
      '第一章.mp3',
      '第二章.mp3',
      '第十章.mp3',
      '第十二章.mp3',
      '第一百章.mp3'
    ]);
  });

  it('sorts nested folder paths segment by segment', () => {
    const input = ['CD10/01.mp3', 'CD2/10.mp3', 'CD2/2.mp3', 'CD1/01.mp3'];
    expect([...input].sort(naturalComparePaths)).toEqual([
      'CD1/01.mp3',
      'CD2/2.mp3',
      'CD2/10.mp3',
      'CD10/01.mp3'
    ]);
  });
});
