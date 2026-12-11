import { describe, expect, it } from 'vitest';
import { quickAppraise, type NotValuableEntry, type TypeNote } from '@jupjup/core';
import { userRules } from '../../../packages/core/src/rules/load-rules.test-helper';
import notes from '../../../packages/rules/notes.json';
import notValuable from '../../../packages/rules/not-valuable.json';
import { catalog } from './data';
import { emptyDetail, groupTitle, headerTags, hitDetail, hitOptions, hitTitle } from './render';

const data = { rules: userRules, notes: notes as TypeNote[], notValuable: notValuable as NotValuableEntry[] };

describe('raycast families', () => {
  it('레어 반지 패캐마흡링: core FCR+ML, extras listed once each', async () => {
    const { groupHits } = await import('@jupjup/core');
    const { familyExtras, familyTitle, familySubtitle } = await import('./render');
    const g = quickAppraise(catalog, data.rules, '레어 반지').groups[0]!;
    const f = groupHits(g.hits).find((x) => x.root?.rule.use === '패캐마흡링')!;
    expect(familyTitle(f, 'ko')).toBe('패캐마흡링');
    expect(familySubtitle(f, 'ko')).toBe('패캐 10 + 마흡 4+');
    const ex = familyExtras(f, 'ko').map((o) => o.text);
    expect(ex.length).toBe(f.variants.length);
    expect(new Set(ex).size).toBe(ex.length);
  });
});

describe('raycast slot rows', () => {
  it('rare: one row each, magic: by prefix/suffix', async () => {
    const { groupHits } = await import('@jupjup/core');
    const { familySlotRows } = await import('./render');
    const ring = quickAppraise(catalog, data.rules, '레어 반지').groups[0]!;
    const ml = familySlotRows(groupHits(ring.hits).find((x) => x.root?.rule.use === '패캐마흡링')!, 'ko', 'rare');
    expect(ml.core.map((r) => [r.slot, r.items.length])).toEqual([['all', 2]]);
    expect(ml.extras).toHaveLength(1);
    const mon = quickAppraise(catalog, data.rules, '매직 모너크').groups[0]!;
    const m = familySlotRows(groupHits(mon.hits)[0]!, 'ko', 'magic');
    expect(m.core.map((r) => [r.label, r.items.map((x) => x.text)])).toEqual([['접두', ['4소켓']]]);
    expect(m.extras.map((r) => [r.label, r.items.length])).toEqual([['접미', 5]]);
  });
});

describe('raycast quick render', () => {
  it('매직 모너크: section title, hit line, detail with example affixes', () => {
    const g = quickAppraise(catalog, data.rules, '매직 모너크').groups[0]!;
    expect(groupTitle(g, 'ko')).toBe('모너크 · 매직');
    expect(headerTags(g, 'ko').map((x) => x.text)).toEqual(['모너크', '매직', '엘리트']);
    expect(headerTags(g, 'ko')[1]!.color?.dark).toBe('#6969FF');
    const h = g.hits[0]!;
    expect(hitTitle(h, 'ko')).not.toBe('');
    const md = hitDetail(g, g.hits.find((x) => x.rule.id === 'magic-shield-4os~1.1')!, 'ko', data);
    const opts = hitOptions(g.hits.find((x) => x.rule.id === 'magic-shield-4os~1.1')!, 'ko');
    expect(opts.map((o) => [o.text, o.slots.map((x) => x.label).join(), o.affixes.join()])).toEqual([
      ['4소켓', '접두', '보석공의'],
      ['쌍패', '접미', '차폐의'],
    ]);
    expect(md).toContain('**참고**\n- 4소켓 가능 베이스는 모너크(아이템 레벨 77+)·이지스·워드뿐');
  });
  it('세트 장갑: detail names the matching set item', () => {
    const g = quickAppraise(catalog, data.rules, '세트 헤비 브레이서').groups[0]!;
    expect(hitDetail(g, g.hits[0]!, 'ko', data)).toContain('트래그울의 발톱');
  });
  it('empty group explains no rule hit', () => {
    const g = quickAppraise(catalog, data.rules, '레어 모너크').groups[0]!;
    expect(emptyDetail(g, 'ko', data)).toMatch(/성립하는 것 없음|규칙이 없습니다/);
  });
});

describe('row titles', () => {
  it('reads naturally', async () => {
    const { slotRowTitle } = await import('@jupjup/core');
    const pre = { slot: 'prefix' as const, label: '접두', items: [] };
    const all = { slot: 'all' as const, label: '', items: [] };
    expect(slotRowTitle(pre, 'core', false)).toBe('필수 접두');
    expect(slotRowTitle(pre, 'extra', false)).toBe('다음 접두 중 하나');
    expect(slotRowTitle(pre, 'extra', true)).toBe('있으면 좋은 접두');
    expect(slotRowTitle(all, 'extra', true)).toBe('있으면 좋은 옵션');
    expect(slotRowTitle(all, 'extra', false)).toBe('다음 중 하나');
  });
});
