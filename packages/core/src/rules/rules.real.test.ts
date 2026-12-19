/** 실제 게임 데이터(packages/data/game) + 실제 규칙 파일(packages/rules/<등급>/<부위>.json)로 검증 (규칙 파일이 바뀌면 여기서 바로 드러난다) */
import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { ITEM_QUALITIES } from '../catalog/alias-search';
import { appraise } from '../catalog/appraise';
import { expandRules } from './expand';
import type { Rule } from './rule';
import { groupRulesByFile, ruleFilePath } from './files';
import { formatRulesJson } from './json-format';
import { ruleFileContents, ruleFileTexts, storedRules, userRules } from './load-rules.test-helper';
import { parseRules } from './schema';
import { searchStats, STAT_ALIASES, statLabel } from './stat-labels';
import { validateRule, validateRules } from './validate';

const catalog = bundledCatalog();

const ko = (t: { ko: string }) => t.ko.replace(/\s/g, ' ');

describe('packages/rules/<등급>/<부위>.json', () => {
  const parsed = parseRules(storedRules);

  it('every rule sits in the file its quality/part says', () => {
    for (const [file, rules] of Object.entries(ruleFileContents)) {
      for (const r of rules) expect(`${r.id} → ${ruleFilePath(r)}`).toBe(`${r.id} → ${file}`);
    }
    expect([...groupRulesByFile(storedRules).keys()].sort()).toEqual(Object.keys(ruleFileContents).sort());
  });

  it('files are written in the app\'s format (short values on one line)', () => {
    for (const [file, rules] of Object.entries(ruleFileContents)) expect(ruleFileTexts[file], file).toBe(formatRulesJson(rules));
  });

  it('passes the schema', () => {
    expect(parsed).toMatchObject({ ok: true });
  });

  it('has no errors or warnings against current data', () => {
    expect(parsed.ok && validateRules(catalog, parsed.rules)).toEqual([]);
  });

  // validateRules() 는 조건을 하나씩만 본다. 여기서는 펼친 조합의 조건이 모두 함께 붙을 수 있는지 본다 (숨긴 규칙도 포함)
  it('every combination is possible on at least one item', () => {
    const all = expandRules(storedRules.map(({ hidden: _, ...r }) => r));
    const items = [
      ...catalog.data.itemTypes.filter((t) => !t.alwaysNormal).map((t) => ({ typeCode: t.code })),
      ...catalog.data.bases.filter((b) => b.spawnable && !b.quest).map((b) => ({ baseCode: b.code })),
    ];
    const possible = new Set<string>();
    for (const item of items) {
      for (const quality of ITEM_QUALITIES) {
        for (const { rule, check } of appraise(catalog, all, { ...item, quality }).rules) if (check.ok) possible.add(rule.id);
      }
    }
    expect(all.map((r) => r.id).filter((id) => !possible.has(id))).toEqual([]);
  });
});

describe('validateRule', () => {
  const rule = (wanted: Rule['wanted'], types = ['jewl'], extra: Partial<Rule> = {}): Rule => ({
    id: 't', target: { types, qualities: ['magic'] }, wanted, tier: 'B', ...extra,
  });

  it('flags unknown stat / type / skill / tab', () => {
    const issues = validateRule(catalog, rule([
      { stat: 'nope' },
      { stat: 'item_singleskill', param: 99999 },
      { stat: 'item_addskill_tab', param: 99 },
    ], ['jewl', 'zzzz']));
    expect(issues.map((i) => `${i.level} ${i.path}`)).toEqual(expect.arrayContaining([
      'error target.types.1', 'error wanted.0.stat', 'error wanted.1.param', 'error wanted.2.param',
    ]));
  });

  it('warns when a condition cannot appear on the target', () => {
    // 작은 부적에 공속 없음, 주얼 공속은 15 고정
    expect(validateRule(catalog, rule([{ stat: 'item_fasterattackrate' }], ['scha']))[0]).toMatchObject({ level: 'warning', path: 'wanted.0' });
    expect(validateRule(catalog, rule([{ stat: 'item_fasterattackrate', min: 16 }]))[0]?.path).toBe('wanted.0');
    expect(validateRule(catalog, rule([{ stat: 'item_fasterattackrate', min: 15 }]))).toEqual([]);
    // +3 스킬 트리는 매직 전용 → 레어 단검이면 경고
    const rare = rule([{ stat: 'item_addskill_tab', param: 21, min: 3 }], ['knif'], { target: { types: ['knif'], qualities: ['rare'] } });
    expect(validateRule(catalog, rare)[0]?.level).toBe('warning');
  });

  it('warns on param for param-less stats and on patch mismatch', () => {
    const issues = validateRule(catalog, rule([{ stat: 'maxhp', param: 1 }], ['scha'], { patch: '2.6' }));
    expect(issues.map((i) => i.path)).toEqual(['patch', 'wanted.0.param']);
  });
});

describe('stat labels & search', () => {
  it('every alias key is a real stat', () => {
    expect(Object.keys(STAT_ALIASES).filter((s) => !catalog.stat(s))).toEqual([]);
  });

  it('labels params as skill tree / skill / class names', () => {
    expect(statLabel(catalog, 'item_addskill_tab', 21)).toEqual({ ko: '악마 기술', en: 'Demon Skills' });
    expect(statLabel(catalog, 'item_addskill_tab', '3').ko).toBe('화염 기술');
    expect(ko(statLabel(catalog, 'item_singleskill', 387))).toBe('정신 결계');
    expect(statLabel(catalog, 'item_addclassskills', 7).ko).toBe('악마술사 기술');
    expect(statLabel(catalog, 'item_fasterattackrate').ko).toBe('공격 속도');
    // 별칭 없는 스탯은 게임 문구 템플릿에서
    expect(statLabel(catalog, 'item_maxhp_percent').ko).toBe('최대 생명력 증가');
  });

  it('searches by korean, english, choseong and aliases', () => {
    const find = (q: string) => searchStats(catalog, q).map((r) => `${r.stat}${r.param !== undefined ? `/${r.param}` : ''}`);
    expect(find('공속')).toContain('item_fasterattackrate');
    expect(find('ias')).toContain('item_fasterattackrate');
    expect(find('ㄱㄱㅅㄷ')).toContain('item_fasterattackrate');
    expect(find('패캐')).toContain('item_fastercastrate');
    expect(find('악마')).toEqual(expect.arrayContaining(['item_addskill_tab/21', 'item_singleskill/382']));
    expect(find('주술')).toContain('item_singleskill/386');
    expect(find('정신 결계')).toContain('item_singleskill/387');
  });
});

describe('packages/rules/not-valuable.json', async () => {
  const entries = (await import('../../../rules/not-valuable.json')).default as import('./not-valuable').NotValuableEntry[];
  it('every entry points at a real stat/type and its tab is not also a valued rule', () => {
    const valued = new Set(userRules.flatMap((r) => r.wanted.filter((c) => c.stat === 'item_addskill_tab').map((c) => `${r.target.types}/${c.param}`)));
    for (const e of entries) {
      expect(catalog.stat(e.stat), e.id).toBeDefined();
      for (const t of e.target.types ?? []) expect(catalog.itemType(t), e.id).toBeDefined();
      expect(valued.has(`${e.target.types}/${e.param}`), e.id).toBe(false);
    }
  });

  it('matches sorceress lightning +3 on a magic circlet', async () => {
    const { notValuableFor } = await import('./not-valuable');
    const hit = notValuableFor(entries, catalog.typeChain('circ'), 'magic', 'item_addskill_tab', 4);
    expect(hit.map((h) => h.reason).join()).toContain('유니크 다이어뎀');
    expect(notValuableFor(entries, catalog.typeChain('circ'), 'magic', 'item_addskill_tab', 3)).toEqual([]);
  });
});

describe('packages/rules/notes.json', async () => {
  const notes = (await import('../../../rules/notes.json')).default as import('./notes').TypeNote[];
  it('glove note shows for magic gloves only', async () => {
    const { notesFor } = await import('./notes');
    expect(notesFor(notes, catalog.typeChain('glov'), 'magic').map((n) => n.id)).toEqual(['magic-gloves-strength']);
    expect(notesFor(notes, catalog.typeChain('glov'), 'rare')).toEqual([]);
    expect(notesFor(notes, catalog.typeChain('tors'), 'magic').map((n) => n.id)).toEqual(['magic-armor-amazon-bases']);
    for (const n of notes) for (const t of n.target.types ?? []) expect(catalog.itemType(t), n.id).toBeDefined();
  });
  it('레어 방패 사용 안 함: 일반 방패만 (팔라·네크 방패, 마법서는 규칙이 있음)', async () => {
    const { notesFor } = await import('./notes');
    const ids = (type: string) => notesFor(notes, catalog.typeChain(type), 'rare').map((n) => n.id);
    expect([ids('shld'), ids('shie')]).toEqual([['rare-shield-none'], ['rare-shield-none']]);
    for (const t of ['ashd', 'head', 'grim']) expect(ids(t), t).not.toContain('rare-shield-none');
    expect([ids('jave'), ids('ajav')]).toEqual([['rare-javelin-none'], ['rare-amazon-javelin-none']]);
  });
});
