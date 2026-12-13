import { bundledCatalog } from '@jupjup/core/bundled';
import type { Rule } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { appraiseScreen, copyNotice, copyText, type Tag } from './index';

const catalog = bundledCatalog();
const rule = (extra: Partial<Rule> = {}): Rule => ({ id: 'r', tier: 'A', target: { types: ['ring'], qualities: ['magic'] }, wanted: [{ stat: 'item_fastercastrate', min: 10 }], ...extra }) as Rule;
const screen = (query: string, mode: 'ko' | 'en', rules: Rule[] = []) => appraiseScreen(catalog, { query, rules, notes: [], mode });
const tags = (s: ReturnType<typeof screen>): Tag[] => s.groups.flatMap((g) => [...g.header.tags, ...g.items.flatMap((x) => x.detail.flatMap((d) => d.rows.flatMap((r) => r.tags ?? [])))]);

describe('누르면 복사', () => {
  it('copies the item name and options in the shown language, not the grade', () => {
    const copies = (mode: 'ko' | 'en') => tags(screen('매직 반지', mode, [rule()])).map((x) => x.copy);
    expect(copies('ko')).toEqual(['반지', undefined, '패캐 10+']);
    expect(copies('en')).toEqual(['Ring', undefined, '10%+ Faster Cast Rate']);
  });

  it('craft recipes and runewords: name, materials, bases, runes', () => {
    const belt = screen('블러드 벨트', 'ko').groups[0]!.items[0]!;
    expect(belt.detail[0]!.rows[0]!.copy).toBe(belt.title);
    expect(belt.detail[1]!.rows[0]!.tags!.map((x) => x.copy)).toEqual(['매직 벨트', '주얼', '탈 룬', '최상급 루비']);
    const rw = screen('죽숨', 'ko').groups[0]!.items[0]!;
    expect(rw.detail[0]!.rows[0]!.copy).toBe(rw.title);
    expect(rw.detail[1]!.rows[0]!.tags!.every((x) => x.copy === x.text)).toBe(true);
  });

  it('drops the popular mark; notice carries the exact name only when it differs', () => {
    expect(copyText('★ 파레 30')).toBe('파레 30');
    expect(copyNotice('패캐 10', '시전 속도 +10%')).toEqual({ title: '복사됨: 패캐 10', message: '시전 속도 +10%' });
    expect(copyNotice('반지', '반지')).toEqual({ title: '복사됨: 반지' });
  });
});
