import { lootFilterBases, parseLootFilter, setShown } from '@jupjup/core';
import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { storedRules } from '../../core/src/rules/load-rules.test-helper';
import { lootFilterScreen, type LootFilterScreenInput } from './loot-filter-screen';

const catalog = bundledCatalog();
const bases = lootFilterBases(catalog, storedRules);
const screen = (input: Partial<LootFilterScreenInput> = {}) => lootFilterScreen(catalog, { bases, overrides: {}, group: 'magic', mode: 'ko', ...input });
const items = (s: ReturnType<typeof screen>) => s.sections.flatMap((x) => x.items);

describe('lootFilterScreen', () => {
  it('베이스마다 보임·숨김과 이유', () => {
    const helm = screen().sections.find((s) => s.title === '투구')!;
    expect(helm.items.find((x) => x.name === '코로나')).toMatchObject({ shown: true, changed: false, reason: '극딮 뚜껑' });
    expect(helm.items.find((x) => x.name === '샤코')).toMatchObject({ shown: false, changed: false, reason: '규칙 없음' });
  });

  it('고른 제외가 목록·바꾼 것·필터에 반영된다', () => {
    const overrides = setShown(bases.filter((b) => b.code === 'urn'), 'magic', false, {});
    const s = screen({ overrides, query: '코로나' });
    expect(items(s)).toMatchObject([{ name: '코로나', shown: false, changed: true }]);
    expect(s.changes.map((c) => c.text)).toEqual(['매직 코로나 숨김']);
    const magicHelm = parseLootFilter(s.payload)!.rules.find((r) => r.name === '매직 투구')!;
    expect(magicHelm.equipmentItemCode).toContain('urn');
    expect(magicHelm.equipmentItemCode).toContain('cap'); // 검색어와 무관하게 전체
  });

  it('검색: 이름·종류·은어·규칙 용도', () => {
    expect(screen({ query: '투구' }).sections.map((s) => s.title)).toContain('투구');
    expect(screen({ query: '뚜껑' }).sections.map((s) => s.title)).toContain('투구');
    expect(items(screen({ query: '극딮 뚜껑' })).map((x) => x.name)).toEqual(expect.arrayContaining(['코로나']));
    expect(items(screen({ query: '없는이름' }))).toEqual([]);
  });

  it('쓰던 필터가 있으면 장비 외 규칙을 이어 쓰고, 필터가 아니면 알린다', () => {
    const existingText = JSON.stringify({
      name: 'mine',
      rules: [{ name: '낮은 골드', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, goldFilterValue: 3000 }],
    });
    const s = screen({ existingText });
    expect(s).toMatchObject({ existing: 'merged', kept: ['낮은 골드'] });
    expect(parseLootFilter(s.payload)?.rules[0]?.goldFilterValue).toBe(3000);
    expect(screen({ existingText: '아무 글' })).toMatchObject({ existing: 'invalid', kept: [] });
    expect(screen()).toMatchObject({ existing: 'none', changes: [] });
  });
});
