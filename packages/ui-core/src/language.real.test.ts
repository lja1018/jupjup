import { bundledCatalog } from '@jupjup/core/bundled';
import { expandRules, lootFilterBases, resolveMod, searchStats, statLabel, type ModCondition, type TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { createFormatter } from './format';
import { DEFAULT_LANGUAGE, languageSwitch, parseDisplayMode } from './language';
import { INITIAL_LOOT_FILTER_STATE, lootFilterScreen } from './loot-filter-screen';

const catalog = bundledCatalog();
const fmt = createFormatter(catalog);
const en = (c: ModCondition, short = true) => fmt.formatCondition(c, 'en', short);

describe('language switch', () => {
  it('flips to the opposite language', () => {
    expect(languageSwitch('ko')).toMatchObject({ mode: 'en', language: 'English' });
    expect(languageSwitch('both').mode).toBe('en');
    expect(languageSwitch('en')).toMatchObject({ mode: 'ko', language: '한글' });
  });
  it('falls back on unknown saved values', () => {
    expect(parseDisplayMode('en', 'ko')).toBe('en');
    expect(parseDisplayMode('jp', 'ko')).toBe('ko');
    expect(parseDisplayMode(null, 'both')).toBe('both');
    // 기본은 한글, 이미 고른 값은 그대로 (두 앱 공통)
    expect([DEFAULT_LANGUAGE, parseDisplayMode(null), parseDisplayMode('both')]).toEqual(['ko', 'ko', 'both']);
  });
});

describe('english conditions use the official enUS text', () => {
  it('fills the value into the game template', () => {
    expect(en({ stat: 'fireresist', min: 30, best: 30 })).toBe('Fire Resist +30%');
    expect(en({ stat: 'item_fastercastrate', min: 20, best: 20 })).toBe('+20% Faster Cast Rate');
    expect(en({ stat: 'item_magicbonus', min: 25, best: 25 })).toBe('25% Better Chance of Getting Magic Items');
    expect(en({ stat: 'item_maxdamage_percent', min: 15, best: 15 })).toBe('+15% Enhanced Damage');
    expect(en({ stat: 'item_addskill_tab', param: 21, min: 3, best: 3 }, false)).toBe('+3 to Demon Skills (Warlock Only)');
    expect(en({ stat: 'item_addclassskills', param: 7, min: 2, best: 2 })).toBe('+2 to Warlock Skills');
  });
  it('lower values accepted: range to the best, or "N+" when the best is unknown', () => {
    expect(en({ stat: 'maxhp', min: 40, best: 80 })).toBe('+40~80 to Life');
    expect(en({ stat: 'fireresist', min: 15 })).toBe('Fire Resist 15%↑');
    expect(en({ stat: 'item_addclassskills', param: 7, min: 2 })).toBe('2↑ to Warlock Skills');
    expect(en({ stat: 'item_req_percent', max: -20 })).toBe('Requirements ≤-20%');
  });
  it('any value: name with the best in parentheses, never "1↑"', () => {
    expect(en({ stat: 'maxhp', min: 1, best: 20 })).toBe('Life (20)');
    expect(en({ stat: 'maxhp', min: 1 })).toBe('Life');
    expect(en({ stat: 'maxhp', min: 1, best: 20 }, false)).toBe('+1~20 to Life');
    expect(en({ stat: 'item_poisonlengthresist', min: 1 })).toBe('Poison Length Reduced');
  });
  it('skill procs drop the blanks the rule does not set', () => {
    expect(en({ stat: 'item_skillonattack', param: 53, min: 1, chance: 8 })).toBe('8% Chance to cast Chain Lightning on attack');
    expect(en({ stat: 'item_skillonhit', param: 66, min: 1, best: 1 })).toBe('Chance to cast Amplify Damage on striking');
    expect(en({ stat: 'item_skillongethit', param: 44, min: 5 })).toBe('Chance to cast level 5↑ Frost Nova when struck');
  });
  it('no official text: official names joined by symbols, leftovers stay korean', () => {
    const res = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
    expect(en({ stat: 'fireresist', sumStats: res, min: 80, sumMinCount: 2 })).toBe('Fire Resist + Lightning Resist + Cold Resist + Poison Resist 80↑ (2줄↑)');
    expect(en({ stat: 'strength', sumStats: ['strength', 'dexterity', 'maxhp', 'tohit', 'mindamage'], sumWeights: [1, 1, 1 / 3, 1 / 5, 1.5], min: 70 })).toBe('Strength + Dexterity + Life÷3 + Attack Rating÷5 + Minimum Damage×1.5 70↑');
    expect(en({ stat: 'firemaxdam', min: 1, colored: true })).toBe('Maximum Fire Damage (색 변경)');
  });
  it('sockets, ethereal, defense', () => {
    expect(fmt.formatSockets({ min: 4, max: 5, orNone: true }, 'en')).toBe('Socketed (0/4~5)');
    expect(fmt.formatEthereal('en', true)).toBe('Ethereal');
    expect(fmt.formatEthereal('en')).toBe('Ethereal (Cannot be Repaired)');
    expect(fmt.formatDefense('867↑', 'en')).toBe('Defense: 867↑');
  });
  it('affix rows are grouped like the game tooltip', () => {
    const pest = catalog.data.affixes.find((a) => a.frequency > 0 && a.includeTypes.includes('scha') && a.mods.some((m) => m.property === 'dmg-pois' && m.max === 299))!;
    expect(fmt.formatMods(pest.mods.map((m) => resolveMod(catalog, m)), 'en')).toBe('+175 poison damage over 6 seconds');
  });
  it('stat names are official; the old short english names still find them', () => {
    expect(statLabel(catalog, 'lifedrainmindam').en).toBe('Life stolen per hit');
    expect(searchStats(catalog, 'life leech').map((s) => s.stat)).toContain('lifedrainmindam');
    expect(searchStats(catalog, 'magic find').map((s) => s.stat)).toContain('item_magicbonus');
  });
});

describe('every user rule in english', () => {
  // 게임에 공식 문구가 없어 한글로 남기기로 한 것 (사용자 2026-12-13) + param 없는 기술 조건
  const KOREAN_LEFT = /\((업그레이드 후|\d줄↑|.+ 제외)\)|^개별 기술|^기술 트리/g;
  it('keeps the same lines as korean and leaves no slang', () => {
    for (const rule of expandRules(userRules)) {
      const ko = fmt.ruleConditions(rule, 'ko');
      const lines = fmt.ruleConditions(rule, 'en');
      expect(lines.map((l) => [l.element, l.slots]), rule.id).toEqual(ko.map((l) => [l.element, l.slots]));
      for (const l of lines) expect(l.text.replace(KOREAN_LEFT, ''), rule.id).not.toMatch(/[가-힣]|%[ds+]{2}|undefined|NaN/);
    }
  });
});

describe('switching keeps the screen structure', () => {
  const screen = (query: string, mode: 'ko' | 'en') => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode });
  it.each(['매직 모너크', '레어 반지', '매직 반지', '레어 신발', '매직 검', '크래프트 장갑', '상급 에테 콜블', '죽숨', '트랑장', '레어 모너크'])('%s', (query) => {
    const shape = (mode: 'ko' | 'en') => screen(query, mode).groups.map((g) => [g.key, g.items.map((x) => [x.key, x.detail.map((s) => [s.role, s.rows.map((r) => r.tags?.length)])])]);
    expect(shape('en')).toEqual(shape('ko'));
  });
  it('올레 / 쌍패 become official text; use and notes are not translated', () => {
    const tags = (q: string) => screen(q, 'en').groups.flatMap((g) => g.items.flatMap((x) => x.detail.flatMap((s) => s.rows.flatMap((r) => r.tags?.map((t) => t.text) ?? []))));
    expect(tags('매직 반지').some((x) => x.includes('All Resistances'))).toBe(true);
    expect(tags('매직 모너크')).toContain('20% Increased Chance of Blocking · +30% Faster Block Rate');
    const texts = (mode: 'ko' | 'en') => screen('매직 모너크', mode).groups[0]!.items.flatMap((x) => x.detail.filter((s) => s.role === 'use').flatMap((s) => s.rows.map((r) => r.text)));
    expect(texts('en')).toEqual(texts('ko'));
  });
  it('loot filter asks the same number of questions in both languages', () => {
    const bases = lootFilterBases(catalog, userRules);
    const q = (mode: 'ko' | 'en', index: number) => lootFilterScreen(catalog, { bases, mode, state: { ...INITIAL_LOOT_FILTER_STATE, step: { kind: 'question', index } } });
    for (const i of [0, 5, 20, 40]) expect(q('en', i).progress).toEqual(q('ko', i).progress);
  });
});
