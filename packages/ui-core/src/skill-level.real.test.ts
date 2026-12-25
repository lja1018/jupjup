import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '@jupjup/core/bundled';
import type { StatRange } from '@jupjup/core';
import { storedRules } from '../../core/src/rules/load-rules.test-helper';
import { createFormatter } from './format';
import { createTooltip } from './tooltip';

const catalog = bundledCatalog();
const tooltip = createTooltip(catalog);
const fmt = createFormatter(catalog);
const text = (s: StatRange, mode: 'ko' | 'en' = 'ko') => tooltip.lines([s], mode)[0]!;
const teleport = catalog.data.skills!.find((s) => s.name.en === 'Teleport')!.id;

/** 기술 레벨은 '레벨'·+ 없이 이름 뒤에 수치만 (사용자 2026-12-25) */
describe('기술 레벨 문구', () => {
  it('한글만 짧게, 영어·복사하는 이름은 공식 문구', () => {
    const all = { stat: 'item_allskills', min: 2, max: 2 };
    const oskill = { stat: 'item_nonclassskill', param: teleport, min: 1, max: 1 };
    expect([text(all).text, text(all, 'en').text]).toEqual(['모든 기술 2', '+2 to All Skills']);
    expect([text(oskill).text, text(oskill, 'en').text]).toEqual(['순간이동 1', '+1 to Teleport']);
    const classes = [0, 1, 2, 3, 4, 5, 6, 7].map((param) => text({ stat: 'item_addclassskills', param, min: 1, max: 2 }));
    for (const l of classes) expect(l.text).toMatch(/^\S+ 기술 1~2$/);
    expect(classes.map((l) => l.name)).toContain('암살자 기술 레벨');
  });
  it('기술이 아닌 옵션의 + 는 그대로', () => {
    expect(text({ stat: 'strength', min: 30, max: 30 }).text).toBe('힘 +30');
    expect(text({ stat: 'passive_fire_mastery', min: 3, max: 5 }).text).toBe('화염 기술 피해 +3~5%');
  });
  it('모든 유니크·규칙에 옛 문구가 없다', () => {
    const uniques = catalog.data.uniques!.flatMap((u) => fmt.uniqueOptions(u, 'ko')).flatMap((l) => [l, ...(l.children ?? [])]).map((l) => l.text);
    const rules = storedRules
      .flatMap((r) => [r, ...(r.extras ?? []).flatMap((g) => g.any).map((e) => ({ ...r, wanted: 'stat' in e ? [e] : (e.wanted ?? []) }))])
      .flatMap((r) => fmt.ruleConditions(r, 'ko').flatMap((l) => l.game ?? []));
    expect(Math.min(uniques.length, rules.length)).toBeGreaterThan(500);
    expect([...uniques, ...rules].filter((t) => /기술 레벨|기술 \+\d|\+\d\S* ?\(.+ 전용\)|^\+\d+ /.test(t))).toEqual([]);
  });
});
