import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import type { ModCondition, Rule, RuleTarget } from '../rules/rule';
import { parseRules } from '../rules/schema';
import { validateRule } from '../rules/validate';
import { appraise } from './appraise';
import { ruleBaseEligibility } from './eligibility';
import { possibleAffixes } from './possible';
import { baseDefenseMax, checkRule, conditionRange } from './satisfy';

const catalog = bundledCatalog();
const FCR = 'item_fastercastrate';
const RES = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
// 테스트 전용 규칙 (가치 기준 아님 — 계산 검증용)
const rule = (type: string, wanted: ModCondition[], target: Partial<RuleTarget> = {}): Rule => ({
  id: 'craft', target: { types: [type], qualities: ['crafted'], ...target }, wanted, tier: 'A',
});
const check = (type: string, wanted: ModCondition[], target: Partial<RuleTarget> = {}) =>
  checkRule(catalog, rule(type, wanted, target), { typeCode: type, quality: 'crafted' });

describe('crafted: fixed mods', () => {
  it('a fixed mod alone satisfies a condition without using an affix', () => {
    const belt = check('belt', [{ stat: FCR, min: 10 }]);
    expect(belt).toMatchObject({ ok: true, crafts: ['caster'] });
    expect(belt.assignment![0]).toMatchObject({ kind: 'craft', stat: { max: 10 } });
    expect(check('belt', [{ stat: FCR, min: 11 }]).ok).toBe(false);
    expect(check('glov', [{ stat: 'item_crushingblow', min: 10 }])).toMatchObject({ ok: true, crafts: ['blood'] });
  });

  it('fixed + random affix add up (caster amulet FCR 20 = 10 + 10)', () => {
    const c = check('amul', [{ stat: FCR, min: 20 }]);
    expect(c).toMatchObject({ ok: true, crafts: ['caster'] });
    expect(c.assignment![0]).toMatchObject({ kind: 'affix', stat: { max: 10 }, fixed: { max: 10 } });
    expect(check('amul', [{ stat: FCR, min: 21 }])).toMatchObject({ ok: false, unmet: [0] });
    // 접사만으로 되는 10 은 모든 종류에서 가능
    expect(check('amul', [{ stat: FCR, min: 10 }]).crafts!.sort()).toEqual(['blood', 'caster', 'hitpower', 'safety']);
  });

  it('fixed mods add on top of a prefix + prefix pair (blood axe ED)', () => {
    const ed = (min: number): ModCondition[] => [{ stat: 'item_maxdamage_percent', min }];
    const rare = (min: number) => checkRule(catalog, rule('axe', ed(min), { qualities: ['rare'] }), { typeCode: 'axe', quality: 'rare' }).ok;
    let best = 0;
    for (let n = 1; n <= 600; n++) if (rare(n)) best = n;
    expect(best).toBeGreaterThan(200);
    expect(check('axe', ed(best + 60))).toMatchObject({ ok: true, crafts: ['blood'] });
    expect(check('axe', ed(best + 61)).ok).toBe(false);
  });

  it('mods of two families never mix', () => {
    const both: ModCondition[] = [{ stat: 'item_crushingblow', min: 5 }, { stat: 'item_knockback', min: 1 }];
    expect(check('glov', [both[0]!]).crafts).toEqual(['blood']);
    expect(check('belt', [{ stat: FCR, min: 5 }, { stat: 'item_openwounds', min: 5 }]).ok).toBe(false);
  });

  it('sum conditions start from the fixed mods', () => {
    const sum = (min: number, sumMinCount?: number): ModCondition[] => [{ stat: 'fireresist', sumStats: RES, min, ...(sumMinCount ? { sumMinCount } : {}) }];
    const alone = check('boot', sum(10), { crafts: ['safety'] });
    expect(alone.assignment![0]).toMatchObject({ kind: 'sum', parts: [], fixed: [{ stat: 'fireresist', max: 10 }] });
    // 화염 고정 + 화염 접사는 한 줄
    const two = check('boot', sum(1, 2), { crafts: ['safety'] }).assignment![0]!;
    expect(two.kind === 'sum' && two.parts.length).toBe(1);
    expect(two.kind === 'sum' && two.parts[0]!.stat.stat).not.toBe('fireresist');
  });

  it('sumLineMin: every counted line must reach the value on its own', () => {
    const lines = (sumLineMin: number, sumMinCount?: number): ModCondition[] => [{ stat: 'fireresist', sumStats: RES, sumLineMin, ...(sumMinCount ? { sumMinCount } : {}) }];
    expect(check('belt', lines(30, 2)).ok).toBe(true);
    expect(check('belt', lines(31), { crafts: ['blood'] }).ok).toBe(false); // 합계였다면 두 줄로 가능
    expect(check('belt', lines(40)).crafts).toEqual(['safety']); // 독 접사 30 + 고정 10
    expect(check('belt', lines(30, 4)).ok).toBe(false); // 접두 3개까지
    expect(check('boot', lines(50), { crafts: ['safety'] }).ok).toBe(true); // 화염 접사 40 + 고정 10
  });

  it('other qualities are untouched', () => {
    expect(checkRule(catalog, rule('belt', [{ stat: FCR, min: 5 }], { qualities: ['rare'] }), { typeCode: 'belt', quality: 'rare' }).ok).toBe(false);
    expect(possibleAffixes(catalog, { typeCode: 'amul', quality: 'rare' }).crafts).toBeUndefined();
  });
});

describe('crafted: recipe family and bases', () => {
  it('target.crafts restricts the family', () => {
    expect(check('amul', [{ stat: FCR, min: 20 }], { crafts: ['caster'] }).ok).toBe(true);
    expect(check('amul', [{ stat: FCR, min: 20 }], { crafts: ['blood'] }).ok).toBe(false);
  });

  it('only recipe bases count: vampirebone gloves are blood, not caster', () => {
    const blood = rule('glov', [{ stat: 'item_crushingblow', min: 10 }], { crafts: ['blood'] });
    const bases = ruleBaseEligibility(catalog, blood);
    expect(bases.filter((b) => b.ok).map((b) => b.base.code).sort()).toEqual(
      catalog.data.bases.filter((b) => b.normCode === 'vgl').map((b) => b.code).sort(),
    );
    expect(bases.filter((b) => !b.ok).every((b) => b.reason === 'craft')).toBe(true);
  });

  it('items without a recipe cannot be crafted', () => {
    for (const typeCode of ['circ', 'swor', 'jewl']) {
      const p = possibleAffixes(catalog, { typeCode, quality: 'crafted' });
      expect([p.prefixes.length, p.notes], typeCode).toEqual([0, ['이 아이템으로 만드는 크래프트 레시피가 없음']]);
    }
    expect(check('circ', [{ stat: FCR, min: 10 }])).toMatchObject({ ok: false, targetReason: 'craft' });
  });

  it('safety fixed defense % counts toward the defense condition', () => {
    const boots = rule('boot', [], { crafts: ['safety'] });
    const base = catalog.data.bases.filter((b) => b.normCode === 'hbt').at(-1)!;
    expect(baseDefenseMax(catalog, boots, { baseCode: base.code, quality: 'crafted' })).toBe(Math.floor(((base.armor!.maxAc + 1) * 130) / 100));
  });
});

describe('crafted: validation and editor range', () => {
  const messages = (r: Rule) => validateRule(catalog, r).map((i) => i.path);
  it('reachable with fixed mods, warns beyond them', () => {
    expect(messages(rule('amul', [{ stat: FCR, min: 20 }], { crafts: ['caster'] }))).toEqual([]);
    expect(messages(rule('amul', [{ stat: FCR, min: 21 }], { crafts: ['caster'] }))).toEqual(['wanted.0']);
    expect(messages(rule('amul', [{ stat: FCR, min: 20 }], { crafts: ['blood'] }))).toEqual(['wanted.0']);
  });
  it('warns on a family the type or quality cannot have', () => {
    expect(messages(rule('axe', [{ stat: 'maxhp', min: 1 }], { crafts: ['caster'] }))).toContain('target.types.0');
    expect(messages(rule('amul', [{ stat: 'maxhp', min: 1 }], { crafts: ['caster'], qualities: ['rare'] }))).toContain('target.crafts');
  });
  it('schema accepts known families only', () => {
    expect(parseRules([rule('amul', [{ stat: FCR, min: 20 }], { crafts: ['caster'] })]).ok).toBe(true);
    expect(parseRules([{ ...rule('amul', [{ stat: FCR, min: 20 }]), target: { types: ['amul'], crafts: ['magic'] } }]).ok).toBe(false);
  });
  it('range = fixed + one affix', () => {
    const range = (crafts?: RuleTarget['crafts']) => conditionRange(catalog, { types: ['amul'], ...(crafts ? { crafts } : {}) }, ['crafted'], { stat: FCR });
    expect(range(['caster'])).toEqual({ min: 5, max: 20 });
    expect(range(['blood'])).toEqual({ min: 10, max: 10 });
    expect(conditionRange(catalog, { types: ['amul'] }, ['rare'], { stat: FCR })).toEqual({ min: 10, max: 10 });
  });
});

describe('crafted: appraise', () => {
  it('marks only affixes that still matter on top of the fixed mods', () => {
    const marked = (min: number) => {
      const r = appraise(catalog, [rule('amul', [{ stat: FCR, min }], { crafts: ['caster'] })], { baseCode: 'amu', quality: 'crafted' });
      expect(r.rules[0]!.check.ok).toBe(true);
      return r.valuableAffixes.size;
    };
    expect(marked(10)).toBe(0); // 고정 옵션으로 이미 충족
    expect(marked(15)).toBeGreaterThan(0);
  });
});
