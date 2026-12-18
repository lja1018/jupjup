import { bundledCatalog } from '../bundled';
import { describe, expect, it } from 'vitest';
import { expandRules } from '../rules/expand';
import type { Rule } from '../rules/rule';
import { storedRules } from '../rules/load-rules.test-helper';
import { appraise, ruleApplies, type AppraiseQuery, type AppraisedRule } from './appraise';
import { possibleAffixes, type ItemQuality } from './possible';
import { quickAppraise } from './quick';
import { checkRule, conditionSources, effectiveConditions, targetMiss } from './satisfy';
import { ITEM_QUALITIES } from './alias-search';
import { searchItems } from './type-labels';

/**
 * 속도 개선(감정 결과 메모 · 무거운 대상 검사를 뒤로 · 조건 후보 메모 · 값어치 접사 지연 계산)이 결과를 바꾸지 않는지.
 * 기준 = 바꾸기 전의 감정을 그대로 옮긴 것: 대상 검사를 먼저, 규칙마다 가능 접사를 새로 계산, 값어치 접사를 바로 계산, 메모 없음.
 */

const catalog = bundledCatalog();
const fresh = (): Rule[] => JSON.parse(JSON.stringify(storedRules));

function reference(rules: Rule[], query: AppraiseQuery) {
  const possible = possibleAffixes(catalog, query);
  const applied: AppraisedRule[] = [];
  const affixes = new Map<string, string[]>();
  const skills = new Map<number, string[]>();
  const push = <K>(m: Map<K, string[]>, k: K, id: string) => {
    const list = m.get(k) ?? [];
    if (!list.includes(id)) list.push(id);
    m.set(k, list);
  };
  for (const rule of expandRules(rules)) {
    if (targetMiss(catalog, rule.target, query) || !ruleApplies(catalog, rule, possible.types, query.quality)) continue;
    const check = checkRule(catalog, rule, query);
    applied.push({ rule, check });
    if (!check.ok) continue;
    const own = possibleAffixes(catalog, query);
    const fixedSets = own.crafts ? own.crafts.filter((o) => check.crafts?.includes(o.family)).map((o) => o.fixed) : [[]];
    for (const c of effectiveConditions(rule)) {
      for (const src of fixedSets.flatMap((fixed) => conditionSources(own, c, [...fixed]))) {
        if (src.kind === 'affix') {
          push(affixes, src.affix.affix.id, rule.id);
          if (src.plus) push(affixes, src.plus.affix.affix.id, rule.id);
        } else if (src.kind === 'sum') {
          for (const p of src.parts) push(affixes, p.affix.affix.id, rule.id);
        } else if (src.kind === 'staffMod') push(skills, src.skillId, rule.id);
      }
    }
  }
  const tier = { S: 0, A: 1, B: 2 } as const;
  applied.sort((a, b) => Number(b.check.ok) - Number(a.check.ok) || tier[a.rule.tier] - tier[b.rule.tier]);
  return { types: possible.types, rules: applied, affixes, skills };
}

/** 비교용: 규칙 id·순서·판정 (접사 기록은 id 로) */
const summary = (rules: AppraisedRule[]) =>
  rules.map(({ rule, check }) =>
    JSON.stringify([rule.id, check], (k, v) => (k === 'affix' && v?.affix?.id ? v.affix.id : k === 'stat' && typeof v === 'object' ? [v.stat, v.param, v.min, v.max] : v)),
  );

/** 짧은 질의에 걸리는 아이템 (종류 위주) + 베이스 몇 개 */
const ITEMS = [...new Map(['ㅁ', 'a', '부', '반지', '모너크', '콜블', '목걸이'].flatMap((q) => searchItems(catalog, q, 8)).map((i) => [`${i.kind}:${i.code}`, i])).values()];

describe('appraise = 바꾸기 전 감정', () => {
  const rules = fresh();
  for (const item of ITEMS) {
    it(`${item.kind} ${item.code}`, () => {
      for (const quality of ITEM_QUALITIES as ItemQuality[]) {
        const query: AppraiseQuery = { ...(item.kind === 'base' ? { baseCode: item.code } : { typeCode: item.code }), quality };
        const want = reference(rules, query);
        const got = appraise(catalog, rules, query);
        expect(got.possible.types, quality).toEqual(want.types);
        expect(summary(got.rules), quality).toEqual(summary(want.rules));
        expect([...got.valuableAffixes], quality).toEqual([...want.affixes]);
        expect([...got.valuableSkills], quality).toEqual([...want.skills]);
        // 두 번째는 메모에서 — 같은 결과
        expect(appraise(catalog, rules, query)).toBe(got);
      }
    });
  }
});

describe('메모', () => {
  it('규칙 배열이 바뀌면 다시 판정한다 (개발 모드에서 규칙 저장)', () => {
    const a = fresh();
    const b = fresh();
    const query: AppraiseQuery = { typeCode: 'amul', quality: 'rare' };
    expect(appraise(catalog, a, query)).not.toBe(appraise(catalog, b, query));
    expect(summary(appraise(catalog, b, query).rules)).toEqual(summary(appraise(catalog, a, query).rules));
  });
  it('아이템 레벨이 다르면 다른 결과', () => {
    const rules = fresh();
    expect(appraise(catalog, rules, { baseCode: 'uit', quality: 'magic', itemLevel: 10 })).not.toBe(appraise(catalog, rules, { baseCode: 'uit', quality: 'magic' }));
  });
});

describe('quickAppraise: 한 글자씩 입력해도(메모가 쌓여도) 처음 보는 것과 같다', () => {
  const typed = ['ㅁ', '모', '모너', '모너크', 'a', '부', '부적', '그리스', '트랑', '상악벨트', '유니크 장갑'];
  const warm = fresh();
  for (const q of typed) {
    it(q, () => {
      const got = quickAppraise(catalog, warm, q);
      const cold = quickAppraise(catalog, fresh(), q);
      const view = (r: typeof got) => r.groups.map((g) => [g.item.kind, g.item.code, g.quality, g.unique?.key, g.ruleCount, g.types, g.hits.map((h) => [h.rule.id, h.check.ok])]);
      expect(view(got)).toEqual(view(cold));
      expect(got.items).toEqual(cold.items);
    });
  }
});

describe('세트·유니크 정렬 (규칙 수 많은 것 먼저)', () => {
  it.each(['트랑', '그리스', '마수'])('%s', (q) => {
    const rules = fresh();
    const expanded = expandRules(rules);
    const count = (key: string, kind: string) => expanded.filter((r) => r.target.items?.includes(key) && (!r.target.qualities || r.target.qualities.includes(kind as never))).length;
    const counts = quickAppraise(catalog, rules, q).groups.filter((g) => g.unique).map((g) => count(g.unique!.key, g.unique!.kind));
    expect(counts.length).toBeGreaterThan(0);
    expect(counts).toEqual([...counts].sort((a, b) => b - a));
  });
});

describe('에테 단어', () => {
  it('"에테" 를 써도 안 써도 결과는 같다 (에테 조건 규칙은 늘 보인다)', () => {
    const rules = fresh();
    const view = (q: string) => quickAppraise(catalog, rules, q).groups.map((g) => [g.item.code, g.quality, g.hits.map((h) => h.rule.id)]);
    expect(view('에테 콜블')).toEqual(view('콜블'));
    expect(view('콜블').some(([, , ids]) => (ids as string[]).some((id) => expandRules(rules).find((r) => r.id === id)?.target.ethereal))).toBe(true);
  });
});
