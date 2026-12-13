import { bundledCatalog } from '@jupjup/core/bundled';
import { officialStatLabel, type Rule } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import { appraiseScreen, copyNotice, createFormatter, type Tag } from './index';

const catalog = bundledCatalog();
const fmt = createFormatter(catalog);
type Mode = 'ko' | 'both' | 'en';
const rule = (wanted: Rule['wanted'], extra: Partial<Rule> = {}): Rule => ({ id: 'r', tier: 'A', target: { types: ['ring'], qualities: ['magic'] }, wanted, ...extra }) as Rule;
const screen = (query: string, mode: Mode, rules: Rule[] = []) => appraiseScreen(catalog, { query, rules, notes: [], mode });
const tags = (s: ReturnType<typeof screen>): Tag[] => s.groups.flatMap((g) => [...g.header.tags, ...g.items.flatMap((x) => x.detail.flatMap((d) => d.rows.flatMap((r) => r.tags ?? [])))]);
const names = (r: Rule, mode: Mode) => fmt.ruleConditions(r, mode).map((c) => c.name);

describe('누르면 복사 = 게임의 정식 이름', () => {
  it('item name and option name in one language, without value; the grade is not copied', () => {
    const copies = (mode: Mode) => tags(screen('매직 반지', mode, [rule([{ stat: 'item_fastercastrate', min: 10 }])])).map((x) => x.copy);
    expect(copies('ko')).toEqual(['반지', undefined, '시전 속도']);
    expect(copies('both')).toEqual(['반지', undefined, '시전 속도']);
    expect(copies('en')).toEqual(['Ring', undefined, 'Faster Cast Rate']);
  });

  it('uses the game text, not our own labels', () => {
    const label = (stat: string, param?: number) => officialStatLabel(catalog, stat, param);
    expect(label('item_goldbonus')).toEqual({ ko: '괴물에게서 얻는 금화 증가', en: 'Extra Gold from Monsters' });
    expect(label('item_deadlystrike')).toEqual({ ko: '치명적 공격', en: 'Deadly Strike' });
    expect(label('item_maxdamage_percent')).toEqual({ ko: '피해 증가', en: 'Enhanced Damage' });
    expect(label('lifedrainmindam')).toEqual({ ko: '적중당 생명력 훔침', en: 'Life stolen per hit' });
    expect(label('passive_pois_pierce')).toEqual({ ko: '적의 독 저항', en: 'Enemy Poison Resistance' });
    expect(label('item_skillonhit', 66)).toEqual({ ko: '타격 시 확률로 피해 증폭 시전', en: 'Chance to cast Amplify Damage on striking' });
    expect(label('item_addclassskills', 1)?.en).toBe('Sorceress Skill Levels');
    expect(label('item_addskill_tab')).toBeUndefined();
  });

  it('combos, sockets, ethereal, defense', () => {
    const res = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
    const all = rule([{ stat: 'sum', sumStats: res, min: 60 } as never], { sockets: { min: 4 }, target: { types: ['shie'], qualities: ['normal'], ethereal: true }, defense: { min: 800 } });
    expect(names(all, 'ko')).toEqual(['모든 저항', '무형', '홈 있음', '방어력']);
    expect(names(all, 'en')).toEqual(['All Resistances', 'Ethereal', 'Socketed', 'Defense']);
  });

  it('craft recipes, runewords and their option lines', () => {
    const belt = screen('블러드 벨트', 'both').groups[0]!.items[0]!;
    expect(belt.detail[0]!.rows[0]!.copy).toBe('블러드 허리띠');
    expect(belt.detail[1]!.rows[0]!.tags!.map((x) => x.copy)).toEqual(['벨트', '주얼', '탈 룬', '최상급 루비']);
    expect(belt.detail[2]!.rows.map((r) => r.copy)).toEqual(['적중당 생명력 훔침', '상처 악화 확률', '생명력']);
    const rw = screen('죽숨', 'en').groups[0]!.items[0]!;
    expect(rw.detail[0]!.rows[0]!.copy).toBe('Breath of the Dying');
    expect(rw.detail[1]!.rows[0]!.tags![0]!.copy).toBe('Vex Rune');
  });

  it('every option in the game and in the rules: no value, placeholder or leftover sign', () => {
    const bad = /[\d%+\u0001]|^-|-$|\(\s*\)|^\s|\s$|\s{2}|undefined/;
    const all = catalog.data.stats.flatMap((s) => {
      const l = s.desc && officialStatLabel(catalog, s.stat);
      return l ? [l.ko, l.en] : [];
    });
    expect(userRules.length).toBeGreaterThan(50);
    for (const r of userRules) for (const mode of ['ko', 'en'] as const) all.push(...names(r, mode).map((n) => n.replaceAll(' + ', ' ')));
    expect(all.length).toBeGreaterThan(300);
    expect([...new Set(all)].filter((x) => bad.test(x))).toEqual([]);
  });

  it('the notice shows what was copied and the exact condition', () => {
    expect(copyNotice('시전 속도', '시전 속도 10 (으뜸)')).toEqual({ title: '복사됨: 시전 속도', message: '시전 속도 10 (으뜸)' });
    expect(copyNotice('반지', '반지')).toEqual({ title: '복사됨: 반지' });
  });
});
