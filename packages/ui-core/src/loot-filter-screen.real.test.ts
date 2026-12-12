import { parseLootFilter } from '@jupjup/core';
import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { storedRules } from '../../core/src/rules/load-rules.test-helper';
import { lootFilterScreen } from './loot-filter-screen';

const catalog = bundledCatalog();

describe('lootFilterScreen', () => {
  it('숨기는 장비 줄과 게임에 붙여넣을 필터', () => {
    const s = lootFilterScreen(catalog, { rules: storedRules });
    expect(s.existing).toBe('none');
    expect(s.hidden[0]).toEqual({ text: '하급', value: '전부' });
    expect(s.hidden.find((r) => r.text === '노멀·상급 무기')?.full).toContain('핸드 액스');
    expect(parseLootFilter(s.payload)?.rules).toHaveLength(s.hidden.length);
  });

  it('쓰던 필터가 있으면 장비 외 규칙을 이어 쓰고, 필터가 아니면 알린다', () => {
    const existingText = JSON.stringify({
      name: 'mine',
      rules: [{ name: '낮은 골드', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, goldFilterValue: 3000 }],
    });
    const s = lootFilterScreen(catalog, { rules: storedRules, existingText });
    expect(s.existing).toBe('merged');
    expect(s.kept).toEqual(['낮은 골드']);
    expect(parseLootFilter(s.payload)?.rules[0]?.goldFilterValue).toBe(3000);
    expect(lootFilterScreen(catalog, { rules: storedRules, existingText: '아무 글' })).toMatchObject({ existing: 'invalid', kept: [] });
  });
});
