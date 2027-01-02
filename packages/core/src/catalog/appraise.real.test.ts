import { bundledCatalog } from '../bundled';
import { describe, expect, it } from 'vitest';
import type { Rule } from '../rules/rule';
import { userRules } from '../rules/load-rules.test-helper';
import { appraise } from './appraise';
import { flattenStats } from './properties';
import * as satisfyModule from './satisfy';
import { checkRule } from './satisfy';

const catalog = bundledCatalog();
// 테스트 전용 규칙 (가치 기준 아님 — 계산 검증용)
const testRules: Rule[] = [{"id": "sample-jewel-ias-ed", "target": {"types": ["jewl"], "qualities": ["magic", "rare"]}, "wanted": [{"stat": "item_fasterattackrate", "min": 15}, {"stat": "item_maxdamage_percent", "min": 30}], "tier": "A"}, {"id": "sample-small-charm-3-20-20", "target": {"types": ["scha"], "qualities": ["magic"]}, "wanted": [{"stat": "maxdamage", "min": 3}, {"stat": "tohit", "min": 20}, {"stat": "maxhp", "min": 20}], "tier": "A"}, {"id": "sample-circlet-2skills-fcr", "target": {"types": ["circ"], "qualities": ["magic", "rare"]}, "wanted": [{"stat": "item_addclassskills", "min": 2}, {"stat": "item_fastercastrate", "min": 20}], "tier": "A"}];
const rules = [...userRules, ...testRules];
const byId = (id: string) => rules.find((r) => r.id === id)!;
const summary = (baseCode: string, quality: 'magic' | 'rare') =>
  appraise(catalog, rules, { baseCode, quality }).rules.map((r) => `${r.rule.id}:${r.check.ok ? 'ok' : r.check.conflict ? 'conflict' : 'unmet'}`);

describe('appraise with user rules + test rules', () => {
  it('magic dagger: only the dagger rules, all satisfiable', () => {
    // 근접 무기 공용 규칙은 단검에 안 뜬다 (사용자 2026-12-31). 엘리트 베이스(7bl)는 풀스옵까지 대상이던 것
    for (const code of ['dgr', '7bl'])
      expect(summary(code, 'magic').sort(), code).toEqual([
        'magic-dagger-demon3-binddemon:ok', 'magic-dagger-demon3-binddemon~1.1:ok', 'magic-dagger-demon3-binddemon~1.2:ok', 'magic-dagger-eldritch-hexsiphon:ok',
      ]);
  });

  it('rare dagger: dagger rules do not apply (magic only)', () => {
    expect(summary('dgr', 'rare').filter((x) => x.includes('dagger'))).toEqual([]);
  });

  it('test rules: jewel, small charm, circlet', () => {
    expect(summary('jew', 'magic').filter((x) => x.startsWith('sample-'))).toEqual(['sample-jewel-ias-ed:ok']);
    expect(summary('cm1', 'magic').filter((x) => x.startsWith('sample-'))).toEqual(['sample-small-charm-3-20-20:ok']);
    expect(summary('cm1', 'magic').filter((x) => x.startsWith('scha-')).every((x) => x.endsWith(':ok'))).toBe(true);
    expect(summary('ci3', 'rare').filter((x) => x.startsWith('sample-'))).toEqual(['sample-circlet-2skills-fcr:ok']);
  });

  it('3/20/20: one prefix covers max dmg + AR, life is the suffix', () => {
    const check = checkRule(catalog, byId('sample-small-charm-3-20-20'), { baseCode: 'cm1', quality: 'magic' });
    const [dmg, ar, life] = check.assignment!;
    expect(dmg!.kind === 'affix' && ar!.kind === 'affix' && dmg!.affix.affix.id === ar!.affix.affix.id).toBe(true);
    expect(life!.kind === 'affix' && life!.affix.affix.kind).toBe('suffix');
  });

  it('marks valuable affixes and staff-mod skills', () => {
    const r = appraise(catalog, rules.filter((x) => x.id.startsWith('magic-dagger-')), { baseCode: 'dgr', quality: 'magic' });
    const names = [...r.valuableAffixes.keys()].map((id) => catalog.affix(id)!.name.ko);
    // 모든 규칙이 +3 요구 → +3 접두사(매직 전용)만
    expect(names.sort()).toEqual(['고약한', '금지된']);
    expect([...r.valuableSkills.keys()].sort()).toEqual([376, 377, 382, 386]);
  });

  it('detects conflicts: two prefixes on a magic item', () => {
    const rule: Rule = {
      id: 'two-prefix', target: { types: ['knif'] }, tier: 'B',
      wanted: [{ stat: 'item_addskill_tab', param: 21, min: 3 }, { stat: 'item_addskill_tab', param: 22, min: 3 }],
    };
    expect(checkRule(catalog, rule, { baseCode: 'dgr', quality: 'magic' })).toMatchObject({ ok: false, conflict: true });
    // 레어는 접두 3개까지지만, 스킬 트리 접두사는 전부 같은 group(125) → 레어에서도 두 트리 동시 불가
    const rare: Rule = { ...rule, wanted: rule.wanted.map((c) => ({ ...c, min: 2 })) };
    expect(checkRule(catalog, rare, { baseCode: 'dgr', quality: 'rare' })).toMatchObject({ ok: false, conflict: true });
  });

  it('staff mods: up to 3 distinct skills', () => {
    const rule = (ids: number[]): Rule => ({
      id: 's', target: { types: ['knif'] }, tier: 'B', wanted: ids.map((param) => ({ stat: 'item_singleskill', param, min: 1 })),
    });
    expect(checkRule(catalog, rule([376, 382, 386]), { baseCode: 'dgr', quality: 'magic' }).ok).toBe(true);
    expect(checkRule(catalog, rule([376, 382, 386, 387]), { baseCode: 'dgr', quality: 'magic' }).conflict).toBe(true);
  });
});

describe('type labels & item search', () => {
  it('every labelled type exists', async () => {
    const { TYPE_LABELS_KO } = await import('./type-labels');
    expect(Object.keys(TYPE_LABELS_KO).filter((c) => !catalog.itemType(c))).toEqual([]);
  });

  it('finds bases and types by korean / choseong', async () => {
    const { searchItems } = await import('./type-labels');
    const find = (q: string) => searchItems(catalog, q).map((r) => `${r.kind}:${r.code}`);
    // 공식 표기는 '써클릿', '서클릿' 은 별칭
    expect(find('써클릿')).toEqual(expect.arrayContaining(['type:circ', 'base:ci0']));
    expect(find('서클릿')).toContain('type:circ');
    expect(find('스몰참')).toContain('type:scha');
    expect(find('단도')).toContain('type:knif');
    expect(find('단검')).toContain('base:dgr');
    expect(find('다이어뎀')).toContain('base:ci3');
    expect(find('단검')).toContain('type:knif');
    expect(find('ㅈㅇ')).toContain('type:jewl');
    // 항상 노멀인 것(물약 등)은 안 나옴
    expect(find('포션')).toEqual([]);
  });

  it('주얼 → one jewel, not the same-named colossal jewel base too (B2)', async () => {
    const { searchItems } = await import('./type-labels');
    const { quickAppraise } = await import('./quick');
    const find = (q: string) => searchItems(catalog, q).map((r) => `${r.kind}:${r.code}`);
    expect(find('주얼')).toContain('type:jewl');
    expect(find('주얼')).not.toContain('base:cjw');
    expect(find('jewel')).not.toContain('base:cjw');
    // 한 등급에 '주얼' 묶음은 하나
    const groups = quickAppraise(catalog, userRules, '주얼').groups.map((g) => `${g.item.label.ko}/${g.quality}`);
    expect(new Set(groups).size).toBe(groups.length);
    // 코드로는 여전히 찾힘
    expect(find('cjw')).toContain('base:cjw');
  });
});

describe('grimoire rules + sockets', () => {
  it('magic and rare grimoire rules are satisfiable', () => {
    expect(summary('wa1', 'magic').sort()).toEqual(['magic-grimoire-chaos3-abyss:ok', 'magic-grimoire-demon3-binddemon:ok', 'magic-grimoire-demon3-binddemon~1.1:ok', 'magic-grimoire-demon3-binddemon~1.2:ok', 'magic-grimoire-eldritch3-block-2os:ok']);
    expect(summary('waf', 'rare')).toEqual(['rare-grimoire-demon2-tainted-consume-boil-2os:ok']);
  });

  it('sockets: grimoire max 2 (gemsockets) regardless of ilvl tier', async () => {
    const { maxSocketsFor } = await import('./satisfy');
    expect(maxSocketsFor(catalog, { typeCode: 'grim', quality: 'rare' })).toBe(2);
    expect(maxSocketsFor(catalog, { baseCode: 'waf', quality: 'rare', itemLevel: 85 })).toBe(2);
    const three: Rule = { ...byId('rare-grimoire-demon2-tainted-consume-boil-2os'), sockets: { min: 3 } };
    expect(checkRule(catalog, three, { typeCode: 'grim', quality: 'rare' })).toMatchObject({ ok: false, socketsOk: false });
  });
});

describe('magic armor 4os rules', () => {
  it('all seven apply to a 4-socket-capable magic armor', () => {
    const ids = summary('uar', 'magic'); // 세이크리드 아머 (4소켓 가능)
    // 4소켓 + (피 100 / 독 지속 / 패힛 24 / 노바 / 프노 / 힘 20 / 민첩 15) — 저장은 규칙 하나의 추가 옵션 7개
    expect(ids.filter((x) => x.startsWith('magic-armor-4os~')).sort()).toEqual([1, 2, 3, 4, 5, 6, 7].map((n) => `magic-armor-4os~1.${n}:ok`));
  });

  it('low-socket base fails only on sockets', () => {
    const r = appraise(catalog, rules, { baseCode: 'qui', quality: 'magic' }); // 퀼티드 아머 (최대 2소켓)
    const fhr = r.rules.find((x) => x.rule.id === 'magic-armor-4os~1.3')!;
    expect(fhr.check).toMatchObject({ ok: false, socketsOk: false });
  });

  it('proc stats are labelled with the skill', async () => {
    const { statLabel, searchStats } = await import('../rules/stat-labels');
    expect(statLabel(catalog, 'item_skillongethit', 48).ko).toBe('피격 시 번개 파장');
    expect(searchStats(catalog, '서릿발').some((s) => s.stat === 'item_skillongethit' && s.param === 44)).toBe(true);
  });
});

describe('sockets come from prefixes on magic/rare', () => {
  const armor = (extra: Partial<Rule>): Rule => ({
    id: 't', target: { types: ['tors'] }, tier: 'B', wanted: [{ stat: 'maxhp', min: 100 }], sockets: { min: 4 }, ...extra,
  });

  it('4os uses the Jeweler\'s prefix (magic only, alvl 55)', () => {
    const c = checkRule(catalog, armor({}), { baseCode: 'uar', quality: 'magic' });
    expect(c.ok).toBe(true);
    const names = c.assignment!.map((s) => (s.kind === 'affix' ? s.affix.affix.nameKey : ''));
    expect(names).toContain("Jeweler's");
  });

  it('4os + another prefix option is impossible on magic (one prefix)', () => {
    const c = checkRule(catalog, armor({ wanted: [{ stat: 'poisonresist', min: 21 }] }), { baseCode: 'uar', quality: 'magic' });
    expect(c).toMatchObject({ ok: false, conflict: true });
  });

  it('rare cannot get 4 sockets (Jeweler\'s is magic only, Mechanist\'s max 2)', () => {
    expect(checkRule(catalog, armor({}), { typeCode: 'tors', quality: 'rare' })).toMatchObject({ ok: false, socketsOk: false });
    // (고래의 라이프 100 은 매직 전용이라 레어 테스트는 라이프 40 으로)
    const rare2 = armor({ wanted: [{ stat: 'maxhp', min: 40 }], sockets: { min: 2 } });
    expect(checkRule(catalog, rare2, { typeCode: 'tors', quality: 'rare' }).ok).toBe(true);
  });

  it('low item level cannot roll Jeweler\'s', () => {
    // 고딕 플레이트(qlvl 32): ilvl 40 → alvl 24 < 55. (세이크리드 아머는 qlvl 85 라 ilvl 이 85 로 올라감)
    expect(checkRule(catalog, armor({}), { baseCode: 'gth', quality: 'magic', itemLevel: 40 }).socketsOk).toBe(false);
    expect(checkRule(catalog, armor({}), { baseCode: 'gth', quality: 'magic', itemLevel: 80 }).ok).toBe(true);
  });
});

describe('ruleBaseEligibility', () => {
  it('magic armor 4os: socket-short bases excluded, ilvl thresholds per base', async () => {
    const { ruleBaseEligibility } = await import('./eligibility');
    const res = ruleBaseEligibility(catalog, userRules.find((r) => r.id === 'magic-armor-4os~1.3')!);
    const by = (code: string) => res.find((r) => r.base.code === code)!;
    expect(by('qui')).toMatchObject({ ok: false, reason: 'sockets' });
    expect(by('aar')).toMatchObject({ ok: true, minItemLevel: 75 });
    expect(by('gth')).toMatchObject({ ok: true, minItemLevel: 71 });
    expect(by('xth')).toMatchObject({ ok: true, minItemLevel: 77 });
    expect(by('uar')).toMatchObject({ ok: true });
    expect(by('uar').minItemLevel).toBeUndefined();
    expect(res.filter((r) => r.ok)).toHaveLength(6 + 9 + 6);
  });

  it('socket-only rule (no options): bases that cannot reach the socket count are excluded', async () => {
    const { ruleBaseEligibility } = await import('./eligibility');
    const res = ruleBaseEligibility(catalog, { id: 't', target: { types: ['h2h2'], qualities: ['normal'] }, wanted: [], sockets: { min: 3, max: 3 }, tier: 'A' });
    expect(res.length).toBeGreaterThan(0);
    for (const r of res) expect(r.ok, r.base.code).toBe(r.base.maxSockets >= 3);
    expect(res.some((r) => !r.ok && r.reason === 'sockets')).toBe(true);
  });
});

describe('magic orb rules + Larzuk sockets', () => {
  it('+2 skills (prefix) + 2 sockets: sockets come from Larzuk, mana from auto mod', () => {
    for (const id of ['magic-orb-cold-sorc2-fcr20-2os~1.1', 'magic-orb-fire-sorc2-fcr20-2os~1.1', 'magic-orb-light-sorc2-fcr20-2os~1.1']) {
      const c = checkRule(catalog, byId(id), { typeCode: 'orb', quality: 'magic' });
      expect(c).toMatchObject({ ok: true, socketsVia: 'larzuk' });
      const mana = c.assignment!.find((s) => s.kind === 'affix' && s.stat.stat === 'maxmana');
      expect(mana?.kind === 'affix' && mana.affix.affix.kind).toBe('auto');
    }
  });

  it('Larzuk limits: magic up to 2, rare 1', async () => {
    const { larzukSockets } = await import('./satisfy');
    expect(larzukSockets('magic', 3)).toBe(2);
    expect(larzukSockets('rare', 3)).toBe(1);
    expect(larzukSockets('magic', 1)).toBe(1);
  });
});

describe('magic paladin shield + glossary', () => {
  it('deflecting + 4os + 40 all res: suffix + Jeweler\'s prefix + auto mod', () => {
    const c = checkRule(catalog, byId('magic-paladin-shield-deflecting-4os~1.1'), { typeCode: 'ashd', quality: 'magic' });
    expect(c).toMatchObject({ ok: true, socketsVia: 'affix' });
    const kinds = new Set(c.assignment!.flatMap((s) => (s.kind === 'affix' ? [`${s.affix.affix.kind}:${s.affix.affix.nameKey}`] : [])));
    expect([...kinds].sort()).toEqual(['auto:Chromatic', "prefix:Jeweler's", 'suffix:of Deflecting'].sort());
  });

  it('glossary terms are searchable', async () => {
    const { searchStats } = await import('../rules/stat-labels');
    const stats = searchStats(catalog, '쌍패').map((s) => s.stat);
    expect(stats.slice(0, 2)).toEqual(['toblock', 'item_fasterblockrate']);
  });
});

describe('paladin shield: ED/AR auto mod variant', () => {
  it('deflecting + 4os + Knight\'s auto mod is ok; with all-res too is impossible (one auto mod)', () => {
    const r = byId('magic-paladin-shield-deflecting-4os~1.2');
    expect(checkRule(catalog, r, { typeCode: 'ashd', quality: 'magic' }).ok).toBe(true);
    const both: Rule = { ...r, wanted: [...r.wanted, { stat: 'fireresist', min: 45 }] };
    expect(checkRule(catalog, both, { typeCode: 'ashd', quality: 'magic' })).toMatchObject({ ok: false, conflict: true });
  });
});

describe('magic circlet', () => {
  it('+2 class / +3 tab prefix + any suffix: every circlet; 3 sockets: Tiara, Diadem', async () => {
    const { ruleBaseEligibility } = await import('./eligibility');
    const rules = userRules.filter((r) => r.id.startsWith('magic-circlet-'));
    expect(rules).toHaveLength(22 * 6 + 11);
    for (const r of rules) {
      const ok = ruleBaseEligibility(catalog, r).filter((e) => e.ok).map((e) => e.base.code).sort();
      expect(ok, r.id).toEqual(r.id.startsWith('magic-circlet-jeweler') ? ['ci2', 'ci3'] : ['ci0', 'ci1', 'ci2', 'ci3']);
    }
  });
});

describe('magic plain shield 4os', () => {
  it('only Monarch (ilvl 77+), Aegis, Ward', async () => {
    const { ruleBaseEligibility } = await import('./eligibility');
    for (const r of userRules.filter((x) => x.id.startsWith('magic-shield-4os-'))) {
      const ok = ruleBaseEligibility(catalog, r).filter((e) => e.ok);
      // 모너크 uit (4솟은 ilvl 77+), 이지스 uow, 워드 uts — 접미사 레벨이 높으면(거수의 75) 셋 다 ilvl 87+
      expect(ok.map((e) => e.base.code).sort(), r.id).toEqual(['uit', 'uow', 'uts']);
      if (r.id === 'magic-shield-4os~1.1') expect(ok.find((e) => e.base.code === 'uit')?.minItemLevel).toBe(77);
      if (r.id === 'magic-shield-4os~1.2') expect(ok.map((e) => e.minItemLevel)).toEqual([87, 87, 87]);
    }
  });
});

describe('magic bow ED 300', () => {
  it('Cruel (prefix) + amp / IAS 20 / max 63 (suffix): ok; elite bows need ilvl 75 unless qlvl ≥ 77', async () => {
    const { ruleBaseEligibility } = await import('./eligibility');
    for (const id of ['magic-bow-ed300~1.1', 'magic-bow-ed300~1.2', 'magic-bow-ed300~1.3']) {
      expect(checkRule(catalog, byId(id), { typeCode: 'bow', quality: 'magic' }).ok, id).toBe(true);
      const el = ruleBaseEligibility(catalog, byId(id));
      expect(el.find((e) => e.base.code === 'sbw')?.ok, id).toBe(false); // 숏보우: 엘리트만 (사용자 2026-12-28)
      expect(el.find((e) => e.base.code === '6lb')).toMatchObject({ ok: true, minItemLevel: 75 }); // 쉐도우 보우
      expect(el.find((e) => e.base.code === '6lw')?.minItemLevel).toBeUndefined(); // 히드라 보우
    }
  });
});

describe('magic melee ED300 + IAS40', () => {
  it('one-handed melee only: ok on 1H types, 2H-only types and 2H bases excluded', () => {
    const r = byId('magic-melee-ed300-ias40');
    for (const t of ['swor', 'axe']) expect(checkRule(catalog, r, { typeCode: t, quality: 'magic' }).ok, t).toBe(true);
    // 클러(사용자 2026-12-28)·단검(2026-12-31)은 제외
    for (const t of ['h2h', 'h2h2', 'knif']) expect(checkRule(catalog, r, { typeCode: t, quality: 'magic' }), t).toMatchObject({ ok: false, targetOk: false });
    // 양손 전용 종류 (미늘창, 아마존 창)
    // (spea 는 하위에 투창이 있어 종류 단위로는 한손 베이스가 존재 → 베이스로 확인)
    for (const t of ['pole', 'aspe']) expect(checkRule(catalog, r, { typeCode: t, quality: 'magic' }), t).toMatchObject({ ok: false, targetOk: false });
    // 베이스 단위: 숏소드 OK, 투핸드 소드(바바리안 한손 가능)·배틀 액스 제외
    const byName = (ko: string) => catalog.data.bases.find((b) => b.name.ko === ko)!.code;
    expect(checkRule(catalog, r, { baseCode: byName('숏소드'), quality: 'magic' }).ok).toBe(true);
    expect(checkRule(catalog, r, { baseCode: byName('투핸드 소드'), quality: 'magic' }).targetOk).toBe(false);
    expect(checkRule(catalog, r, { baseCode: byName('배틀 액스'), quality: 'magic' }).targetOk).toBe(false);
    expect(checkRule(catalog, r, { baseCode: byName('스피어'), quality: 'magic' }).targetOk).toBe(false);
    // 감정 목록에서도 양손 베이스에는 규칙이 안 뜸
    expect(summary(byName('투핸드 소드'), 'magic').some((x) => x.startsWith('magic-melee-'))).toBe(false);
    const anyWeapon: Rule = { ...r, target: { types: ['weap'], qualities: ['magic'] } };
    for (const t of ['bow', 'xbow', 'wand', 'staf', 'orb']) expect(checkRule(catalog, anyWeapon, { typeCode: t, quality: 'magic' }).ok, t).toBe(false);
  });
});

describe('summed stats (affix + auto mod) and excludeTypes', () => {
  it('amazon javelin: 6 javelin skills = Lancer\'s prefix +3 + Lancer\'s auto +3, plus IAS 40', () => {
    const c = checkRule(catalog, byId('magic-amazon-javelin-6jav-ias40'), { typeCode: 'ajav', quality: 'magic' });
    expect(c.ok).toBe(true);
    const six = c.assignment![0]!;
    expect(six.kind === 'affix' && [six.affix.affix.kind, six.plus?.affix.affix.kind]).toEqual(['prefix', 'auto']);
    // 일반 투창은 대상 아님
    expect(summary('jav', 'magic').some((x) => x.startsWith('magic-amazon-javelin'))).toBe(false);
    // +6 은 레어 불가 (창기병의 매직 전용)
    const rare: Rule = { ...byId('magic-amazon-javelin-6jav-ias40'), target: { types: ['ajav'], qualities: ['rare'] } };
    expect(checkRule(catalog, rare, { typeCode: 'ajav', quality: 'rare' }).ok).toBe(false);
  });

  it('melee ED300+IAS40 excludes throwing weapons', () => {
    const r = byId('magic-melee-ed300-ias40');
    for (const t of ['tkni', 'taxe', 'jave', 'ajav']) expect(checkRule(catalog, r, { typeCode: t, quality: 'magic' }), t).toMatchObject({ ok: false, targetOk: false, targetReason: 'excluded' });
  });
});

describe('magic gloves', () => {
  it('3 javelin + IAS 20 (glove max)', () => {
    expect(checkRule(catalog, byId('magic-gloves-3jav-ias20'), { typeCode: 'glov', quality: 'magic' }).ok).toBe(true);
  });
});

describe('magic sword 3 warcry + Larzuk 2os', () => {
  it('all 13 rules ok on swords: warcry prefix, suffix option, sockets via Larzuk', () => {
    const ids = userRules.filter((r) => r.id.startsWith('magic-sword-3warcry-')).map((r) => r.id);
    expect(ids).toHaveLength(13);
    for (const id of ids) {
      // 에테는 필수가 아님 (선호 — note)
      expect(byId(id).target.ethereal, id).toBeUndefined();
      expect(checkRule(catalog, byId(id), { typeCode: 'swor', quality: 'magic' }), id).toMatchObject({ ok: true, socketsVia: 'larzuk' });
    }
    // 2H 검도 포함
    const twoHand = catalog.data.bases.find((b) => b.name.ko === '콜로서스 블레이드')!.code;
    expect(checkRule(catalog, byId('magic-sword-3warcry-2os~1.1'), { baseCode: twoHand, quality: 'magic' }).ok).toBe(true);
  });

  it('ethereal: bases without durability cannot be ethereal', () => {
    const r: Rule = { id: 'e', target: { types: ['jewl'], ethereal: true }, tier: 'B', wanted: [{ stat: 'item_fasterattackrate', min: 15 }] };
    expect(checkRule(catalog, r, { typeCode: 'jewl', quality: 'magic' })).toMatchObject({ ok: false, targetReason: 'ethereal' });
  });
});

describe('look (colour) conditions on swords', () => {
  it('colored conditions only accept colour-changing suffixes', () => {
    const look = userRules.filter((r) => r.id.startsWith('magic-sword-3warcry-2os~') && r.wanted.some((w) => w.colored));
    expect(look).toHaveLength(13);
    for (const r of look) {
      const c = checkRule(catalog, r, { typeCode: 'swor', quality: 'magic' });
      expect(c.ok, r.id).toBe(true);
      for (const src of c.assignment!.slice(1)) expect(src.kind === 'affix' && src.affix.affix.transformColor, r.id).toBeTruthy();
    }
    // 화염: 색 없는 '불의'(of Fire) 는 인정 안 됨, 색 있는 '작열의'(of Burning) 부터
    const possible = appraise(catalog, [], { typeCode: 'swor', quality: 'magic' }).possible;
    const { conditionSources } = satisfyModule;
    const names = conditionSources(possible, { stat: 'firemaxdam', min: 1, colored: true }).map((s) => (s.kind === 'affix' ? s.affix.affix.nameKey : ''));
    expect(names).toContain('of Burning');
    expect(names).not.toContain('of Fire');
    expect(names).not.toContain('of Flame');
  });
  it('colour steps come from the data: life/mana leech 6+, max damage 11+, min damage 9+, strength 10+', () => {
    const { possible } = appraise(catalog, [], { typeCode: 'swor', quality: 'magic' });
    const lowest = (stat: string) =>
      Math.min(...satisfyModule.conditionSources(possible, { stat, min: 1, colored: true }).map((s) => (s.kind === 'affix' ? s.stat.min : 0)));
    expect(['lifedrainmindam', 'manadrainmindam', 'maxdamage', 'mindamage', 'strength'].map(lowest)).toEqual([6, 6, 11, 9, 10]);
  });
  it('the colour is that of an affix that fits with the other conditions', () => {
    const { possible } = appraise(catalog, [], { typeCode: 'swor', quality: 'magic' });
    const cold = { stat: 'coldmaxdam', min: 1, colored: true as const };
    // 콜뎀은 접두사 Light Blue / 접미사 Dark Blue. 3함성(접두)과 함께면 접미사만
    expect(satisfyModule.conditionColors(possible, [cold], 0).sort()).toEqual(['dblu', 'lblu']);
    expect(satisfyModule.conditionColors(possible, [{ stat: 'item_addskill_tab', min: 3, param: 14 }, cold], 1)).toEqual(['dblu']);
  });
});

describe('prefix + suffix summing', () => {
  it('40 MF ring = prefix 15 + suffix 25', () => {
    const c = checkRule(catalog, byId('magic-ring-mf40'), { typeCode: 'ring', quality: 'magic' });
    expect(c.ok).toBe(true);
    const src = c.assignment![0]!;
    if (src.kind !== 'affix') throw new Error('expected affix');
    expect(src.affix.affix.kind).toBe('prefix');
    expect(src.plus?.affix.affix.kind).toBe('suffix');
  });
});

describe('excludeParams (추가 스킬)', () => {
  it('extra skill must differ from the required one', () => {
    const base = byId('magic-necro-head-pb3-spear-bone~1.3');
    const r: Rule = { ...base, wanted: [...base.wanted.slice(0, -1), { stat: 'item_singleskill', min: 1, excludeParams: [84] }] };
    const c = checkRule(catalog, r, { typeCode: 'head', quality: 'magic' });
    expect(c.ok).toBe(true);
    const skills = c.assignment!.filter((a) => a.kind === 'staffMod').map((a) => (a.kind === 'staffMod' ? a.skillId : 0));
    expect(new Set(skills).size).toBe(2);
    // 뼈 창만 허용되는 추가 스킬이면 불가
    const only: Rule = { ...r, wanted: [{ stat: 'item_singleskill', min: 1, param: 84, excludeParams: [84] }] };
    expect(checkRule(catalog, only, { typeCode: 'head', quality: 'magic' }).ok).toBe(false);
  });
});

describe('normal quality (노멀·상급)', () => {
  it('no prefixes/suffixes, only auto + staff mods; sockets any count up to base max', () => {
    expect(checkRule(catalog, byId('normal-claw-ls-mb~1.1'), { typeCode: 'h2h2', quality: 'normal' }).ok).toBe(true);
    // 접두사 기반 규칙은 노멀로는 불가
    const r = byId('magic-claw-trap3-ls-core~1.1');
    expect(checkRule(catalog, { ...r, target: { ...r.target, qualities: ['normal'] } }, { typeCode: 'h2h2', quality: 'normal' }).ok).toBe(false);
    const c = checkRule(catalog, byId('normal-paladin-shield-allres40-3os'), { typeCode: 'ashd', quality: 'normal' });
    expect(c).toMatchObject({ ok: true, socketsVia: 'normal' });
  });

  it('every normal claw rule (expanded) is satisfiable on every target base', () => {
    const claws = userRules.filter((r) => r.id.startsWith('normal-claw-'));
    expect(claws.length).toBeGreaterThan(10);
    for (const r of claws) {
      const queries = r.target.bases?.length ? r.target.bases.map((baseCode) => ({ baseCode })) : [{ typeCode: 'h2h2' }];
      const ok = queries.every((q) => checkRule(catalog, r, { ...q, quality: 'normal' }).ok);
      expect(ok, r.id).toBe(true);
    }
  });
  it('PK claws: talons only, 3 sockets; plain chaos stays on every claw base (user 2026-12-20)', () => {
    const pk = userRules.filter((r) => r.id.startsWith('normal-claw-3os-pk-'));
    const extras = (id: string) => pk.filter((r) => r.id.startsWith(`${id}~`)).map((r) => r.wanted.at(-1)).map((w) => `${w!.param}:${w!.min}`);
    expect(extras('normal-claw-3os-pk-mb')).toEqual(['271:1', '263:1', '279:3', '277:1']);
    expect(extras('normal-claw-3os-pk-mb-ls')).toEqual(['263:1', '279:1']);
    expect(extras('normal-claw-3os-pk-mb-wb')).toEqual(['279:1']);
    expect(extras('normal-claw-3os-pk-fade')).toEqual(['278:1']);
    for (const r of pk) {
      expect(r.sockets, r.id).toEqual({ min: 3, max: 3 });
      expect(r.note, r.id).toContain('증어레가 붙으면 오히려 인기 없음');
      for (const baseCode of ['9tw', '7tw']) expect(checkRule(catalog, r, { baseCode, quality: 'normal' }).ok, r.id).toBe(true);
      expect(checkRule(catalog, r, { baseCode: '7ar', quality: 'normal' }), r.id).toMatchObject({ ok: false, targetReason: 'excluded' });
    }
    for (const id of ['normal-claw-3os-mb-chaos', 'normal-claw-3os-mosaic-fade']) {
      expect(checkRule(catalog, byId(id), { baseCode: '7ar', quality: 'normal' }).ok, id).toBe(true);
    }
  });
  it('bases target: only listed bases', () => {
    const r = byId('normal-paladin-shield-targe-vortex-ed-ar-4os');
    expect(checkRule(catalog, r, { baseCode: 'paf', quality: 'normal' }).ok).toBe(true);
    expect(checkRule(catalog, r, { baseCode: 'pa9', quality: 'normal' })).toMatchObject({ ok: false, targetReason: 'excluded' });
  });
});

describe('set / unique (uniques.json)', async () => {
  const { uniqueDefense } = await import('./uniques');
  const item = (key: string) => catalog.data.uniques!.find((u) => u.key === key)!;
  it('defense formula matches user values', () => {
    expect(uniqueDefense(catalog, item("Griswold's Honor"))).toMatchObject({ min: 290, max: 333 });
    expect(uniqueDefense(catalog, item("Trang-Oul's Claws"), { upgraded: true })).toMatchObject({ min: 89, max: 97, baseCode: 'umg' });
    expect(uniqueDefense(catalog, item("Trang-Oul's Girth"))).toMatchObject({ min: 134, max: 166 });
    expect(uniqueDefense(catalog, item("Trang-Oul's Wing"), { upgraded: true })).toMatchObject({ max: 271, baseCode: 'nee' });
    expect(uniqueDefense(catalog, item('Herald of Zakarum'), { upgraded: true, ethereal: true })?.max).toBe(867);
  });

  it('set item with ED only in its partial set bonus: base max + 1 (user example 2026-12-11)', () => {
    const cage = item("Immortal King's Soul Cage"); // 세이크리드 아머 487~600, +400 방어
    expect(uniqueDefense(catalog, { ...cage, setBonus: undefined })).toMatchObject({ min: 887, max: 1000 });
    const withBonus = { ...cage, setBonus: [{ items: 2, mods: [{ property: 'ac%', min: 50, max: 50 }] }] };
    expect(uniqueDefense(catalog, withBonus)).toMatchObject({ min: 1001, max: 1001 });
  });

  it('ED items: base max + 1, re-rolled after upgrade (user example 2026-12-11)', () => {
    // 마수: (11+1) × 1.3 + 10 = 25 (방상 20~30 이라 최소는 × 1.2)
    expect(uniqueDefense(catalog, item('Magefist'))).toMatchObject({ min: 24, max: 25, baseCode: 'tgl' });
    // 업글(앱은 엘리트까지 바로): 크루세이더 건틀릿 59~68 다시 굴림, +1 없음 → 59 × 1.2 + 10 = 80 ~ 68 × 1.3 + 10 = 98
    expect(uniqueDefense(catalog, item('Magefist'), { upgraded: true })).toMatchObject({ min: 80, max: 98, baseCode: 'utg' });
    // 에테: (11+1) × 1.5 = 18 → × 1.3 = 23 → + 10 = 33
    expect(uniqueDefense(catalog, item('Magefist'), { ethereal: true })?.max).toBe(33);
    // 에테 + 업글: 크루세이더 건틀릿 59~68 → × 1.5 내림 88~102 → × 1.2~1.3 내림 105~132 → + 10 = 115~142
    expect(uniqueDefense(catalog, item('Magefist'), { upgraded: true, ethereal: true })).toMatchObject({ min: 115, max: 142, baseCode: 'utg' });
  });

  it('user set/unique rules are satisfiable, and fail when pushed past the data', () => {
    for (const r of userRules.filter((x) => x.target.qualities?.some((q) => q === 'set' || q === 'unique'))) {
      const quality = r.target.qualities![0] as 'set' | 'unique';
      expect(checkRule(catalog, r, { typeCode: r.target.types![0]!, quality }).ok, r.id).toBe(true);
      if (r.defense && !r.id.endsWith('-def330')) { // 330 은 킵 기준이라 으뜸보다 낮음
        const over = { ...r, defense: { ...r.defense, min: r.defense.min + 1 } };
        expect(checkRule(catalog, over, { typeCode: r.target.types![0]!, quality }).ok, r.id).toBe(false);
      }
    }
    // 업그레이드 없이는 트래그울 발톱 97 불가 (헤비 브레이서 44+30=74)
    const claws = userRules.find((x) => x.id === 'set-gloves-trangoul-def97')!;
    expect(checkRule(catalog, { ...claws, defense: { min: 97 } }, { typeCode: 'glov', quality: 'set' }).ok).toBe(false);
    // 알마 네그라 증뎀 76 은 범위 밖 (40~75)
    const alma = userRules.find((x) => x.id === 'unique-paladin-shield-alma-eth-pal2')!;
    expect(checkRule(catalog, { ...alma, wanted: [alma.wanted[0]!, { stat: 'item_maxdamage_percent', min: 76 }] }, { typeCode: 'ashd', quality: 'unique' }).ok).toBe(false);
  });

  it('appraise on a set base lists only set rules for that item', () => {
    const names = appraise(catalog, rules, { baseCode: 'xmg', quality: 'set' }).rules.map((r) => `${r.rule.id}:${r.check.ok}`);
    expect(names).toEqual(['set-gloves-trangoul-def97:true']);
  });
});

describe('normal socket/defense rules', () => {
  it('eth armor 750: archon/sacred yes, dusk shroud no; monarch 148 needs non-eth max', () => {
    const r = byId('normal-armor-750-3os-eth');
    expect(checkRule(catalog, r, { baseCode: 'utp', quality: 'normal' }).ok).toBe(true);
    expect(checkRule(catalog, r, { baseCode: 'uar', quality: 'normal' }).ok).toBe(true);
    expect(checkRule(catalog, r, { baseCode: 'uui', quality: 'normal' }).ok).toBe(false);
    expect(checkRule(catalog, byId('normal-monarch-148-4os'), { baseCode: 'uit', quality: 'normal' }).ok).toBe(true);
    expect(checkRule(catalog, { ...byId('normal-monarch-148-4os'), defense: { min: 149 } }, { baseCode: 'uit', quality: 'normal' }).ok).toBe(false);
  });
  it('amazon bow 4os needs +3 bow skills (auto mod)', () => {
    expect(checkRule(catalog, byId('normal-amazon-bow-4os'), { baseCode: 'amb', quality: 'normal' }).ok).toBe(true);
  });
});

describe('rare two-handed melee (user 2026-12-11, 풀스·극증 2027-01-03)', () => {
  const ids = userRules.filter((r) => r.id.startsWith('rare-melee-2h-')).map((r) => r.id);
  it('every expanded combo is satisfiable on an elite two-hander and excluded on a one-hander', () => {
    expect(ids.length).toBe(2);
    for (const id of ids) {
      // 글로리어스 액스(7gi, 엘리트 양손 도끼) 가능 / 버서커 액스(7wa, 한손) 제외
      expect(checkRule(catalog, byId(id), { baseCode: '7gi', quality: 'rare' }).ok, id).toBe(true);
      expect(checkRule(catalog, byId(id), { baseCode: '7wa', quality: 'rare' }), id).toMatchObject({ ok: false, targetReason: 'hands' });
    }
  });
  it('upgradeable lower tiers count too (normal two-hander)', () => {
    for (const id of ids) expect(checkRule(catalog, byId(id), { baseCode: 'gix', quality: 'rare' }).ok, id).toBe(true);
  });
});
