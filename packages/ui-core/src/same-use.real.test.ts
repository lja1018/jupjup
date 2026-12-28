import { bundledCatalog } from '@jupjup/core/bundled';
import type { DisplayMode, Rule, TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import { comboRules } from './combo-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotRow, slotTexts, useTexts } from './card-text.test-helper';
import type { Card } from './layout';

const catalog = bundledCatalog();
const group = (query: string, key: string, rules: Rule[] = userRules, mode: DisplayMode = 'ko') =>
  appraiseScreen(catalog, { query, rules, notes: rules === userRules ? (notes as TypeNote[]) : [], mode }).groups.find((g) => g.key === key)!;
const cardOf = (g: ReturnType<typeof group>, title: string) => g.items.find((x) => x.title === title)!.card!;
const combos = (c: Card) => slotRow(c, '조합 1개') ?? [];
const flows = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'flow' ? [b.items.map((x) => x.text).join(', ')] : []));
const memo = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));
const rows = (g: ReturnType<typeof group>) => g.compare!.card.blocks.flatMap((b) => (b.kind === 'table' ? b.rows.map((r) => r.map((x) => x.text)) : []));

describe('같은 용도는 카드 한 장', () => {
  it('크래프트 목걸이: 직업만 다른 광패아뮬 8개 → 한 장, 선호·메모는 한 번', () => {
    const g = group('크래프트 목걸이', 'type:amul:crafted');
    expect(g.items.map((x) => [x.title, x.subtitle])).toEqual([['광패아뮬', '캐스터 + 다음 중 하나'], ['삥 아뮬', '캐스터 + 마흡 (8) + 삥 80']]);
    const c = cardOf(g, '광패아뮬');
    expect(combos(c)).toEqual(['바바 2 · 패캐 15~20', '어쌔 2 · 패캐 17~20', '아마·드루 2 · 패캐 19~20', '네크·팔라·소서·워록 2 · 패캐 20']);
    expect(slotRow(c, '접미 최대 3개')).toEqual(['- 라회 9↑ (10)   중감 75   힘 30   민 20   피 60']);
    expect(memo(c)).toHaveLength(3);
    expect(g.compare!.count).toBe('2가지');
    expect(rows(g)).toEqual([
      ['광패아뮬', '캐스터', '바바 2', '패캐 15~20'],
      ['', '', '어쌔 2', '패캐 17~20'],
      ['', '', '아마·드루 2', '패캐 19~20'],
      ['', '', '네크·팔라·소서·워록 2', '패캐 20'],
      ['삥 아뮬', '캐스터', '마흡 (8)', '삥 80'],
    ]);
  });

  it('매직 클로: 일부 조합의 선호·메모에는 어느 조합인지', () => {
    const g = group('매직 클러', 'type:h2h2:magic', comboRules);
    expect(g.items).toHaveLength(8);
    const buff = cardOf(g, '버프 클러');
    expect(combos(buff)).toEqual(['그림자 단련 3 · 흐리기 2↑', '암살자 2 · 흐리기 3']);
    expect(useTexts(buff)).toEqual([['흐리기 3', '선호: 맹독   2소켓(L)']]);
    expect(memo(buff)).toContain('스왑해서 흐리기 레벨을 올리는 PK 용도');
    expect(memo(buff).filter((x) => x.includes('착용 요구 힘') || x.includes('최고 클러'))).toEqual(['그림자 단련 3 + 흐리기 3↑ — 맹독 3↑, 맹독 3↑ + 2소켓: 버프 최고 클러']);
    const trap = cardOf(g, '극트랩씬');
    expect(combos(trap)).toEqual(['덫 3 · 번개 파수기 2↑', '암살자 2 · 번개 파수기 3']);
    expect(useTexts(trap)).toEqual([['번개 파수기 3', '선호: 공속 40']]);
  });

  it('매직 셉터 피스트딘: 접두만 다르니 표 하나로, 선호는 순위 순서대로', () => {
    const g = group('매직 셉터', 'type:scep:magic');
    const c = cardOf(g, '피스트딘');
    expect(combos(c)).toEqual([]);
    expect(slotRow(c, '접두 1개')).toEqual(['전투 3 [장미 낙인의]', '성기사 2 [사제의]']);
    // 1순위 속죄·선고 → 2순위 광신·열의 → 3순위 원기·정화·구원·홀쇽·홀파·홀프 (사용자 2026-12-06)
    expect(slotRow(c, '스태프 최대 3개')).toEqual(['천상의 주먹 3', '- 속죄   선고', '- 광신   열의   신성한 빛줄기', '- 원기   정화   구원   신성한 충격   신성한 불꽃   신성한 빙결']);
    expect(slotRow(c, '소켓')).toEqual(['- 2소켓(L)']);
    expect(useTexts(c)).toEqual([]);
    expect(memo(c)).toEqual([]);
  });

  it("메모 앞에 이름을 붙여도 ':' 가 두 번 나오지 않는다 (사용자 2026-12-28)", () => {
    const all = ['매직 셉터', '매직 클러', '노말 클러', '레어 반지', '레어 뚜껑', '노말 팔라 방패', '레어 팔라 방패', '레어 폴암'].flatMap((query) =>
      appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items.flatMap((x) => (x.card ? memo(x.card) : []))));
    expect(all).toContain('체라링 — 연쇄 번개 8%: 레벨 무관');
    expect(all.filter((x) => x.split(': ').length > 2)).toEqual([]);
  });

  it('수치만 높은 같은 조합은 한 줄로: 카드·비교표 모두 (흐리기 3↑ 은 흐리기 2↑ 에 들어 있다)', () => {
    const table = rows(group('매직 클러', 'type:h2h2:magic', comboRules));
    const under = (prefix: string) => {
      const from = table.findIndex((r) => r[0] === prefix) + 1;
      return table.slice(from, table.findIndex((r, i) => i >= from && !r[0])).filter((r) => ['버프 클러', '극트랩씬'].includes(r[1]!));
    };
    expect(under('그림자 단련 3')).toEqual([['흐리기 2↑', '버프 클러']]);
    expect(under('덫 3')).toEqual([['번개 파수기 2↑', '극트랩씬']]);
    // 용도가 없는 묶음의 '다음 중 하나' 후보도 (뼈 영혼 3↑ / 뼈 영혼)
    const pair = (min: number) => ({ wanted: [{ stat: 'toblock', min: 20, best: 20 }, { stat: 'item_fasterblockrate', min: 30, best: 30 }, { stat: 'item_singleskill', param: 93, min }] });
    const spear: Rule = {
      id: 'spear', tier: 'A', target: { types: ['head'], qualities: ['magic'] }, extrasOnly: true, sockets: { min: 2 },
      wanted: [{ stat: 'item_addskill_tab', param: 7, min: 3, best: 3 }, { stat: 'item_singleskill', param: 84, min: 3 }],
      extras: [{ tier: 'A', any: [pair(3), pair(1), { stat: 'item_singleskill', param: 87, min: 3 }] }],
    };
    const bone = group('매직 부두 머리', 'type:head:magic', [spear]).items[0]!;
    const picks = combos(bone.card!);
    expect(picks).toEqual(['쌍패 · 뼈 영혼', '노화 3']);
    expect(bone.accessories[0]!.text).toBe(`${picks.length}종`);
  });

  it('매직 네크 방패: 독넥·본넥 두 장, 비교표의 공통 선호는 둘 다에 있는 것만', () => {
    const g = group('매직 부두 머리', 'type:head:magic');
    expect(g.items.map((x) => x.title)).toEqual(['독넥', '본넥']);
    expect(flows(g.compare!.card)).toEqual(['쌍패, 피 60, 2소켓(L)']);
  });

  it('조합이 하나만 남으면 고르는 상자 없이 필수로', () => {
    const make = (id: string, min: number, note?: string): Rule => ({ id, tier: 'A', use: '가', ...(note ? { note } : {}), target: { types: ['amul'], qualities: ['rare'] }, wanted: [{ stat: 'item_addclassskills', param: 1, min: 2, best: 2 }, { stat: 'item_fastercastrate', min }] });
    const g = group('레어 목걸이', 'type:amul:rare', [make('a', 10, '비쌈'), make('b', 8)]);
    expect(g.items.map((x) => [x.title, x.subtitle])).toEqual([['가', expect.not.stringContaining('다음 중 하나')]]);
    const c = g.items[0]!.card!;
    expect(slotTexts(c).map((r) => r[0])).not.toContain('조합 1개');
    expect(memo(c)).toEqual([expect.stringMatching(/^패캐 10.*: 비쌈$/)]);
  });

  it('대표 조건이 없던 묶음(다음 중 하나)은 후보마다 조합 하나 (삥바바)', () => {
    const c = cardOf(group('매직 바바 뚜껑', 'type:phlm:magic', comboRules), '삥바바');
    expect(combos(c)).toEqual(['함성 3 · 아이템 발견 3', '야만용사 2 · 아이템 발견 3', '3소켓 · 피 100']);
    expect(useTexts(c)).toEqual([['3소켓 · 피 100', '선호: 아이템 발견']]);
  });

  it('영어는 공식 문구 그대로 직업마다 한 줄', () => {
    const lines = combos(cardOf(group('크래프트 목걸이', 'type:amul:crafted', userRules, 'en'), '광패아뮬'));
    expect(lines).toHaveLength(8);
    expect(lines[0]).toContain('Barbarian Skill Levels');
  });
});

describe('합치지 않는 것', () => {
  it("노멀 클로: '역병' 과 '역병 · 트랩씬' 은 다른 용도", () => {
    const g = group('노멀 클로', 'type:h2h2:normal');
    expect(g.items).toHaveLength(8);
    expect(rows(g)).toHaveLength(13);
    expect(g.items.map((x) => x.title)).toEqual(expect.arrayContaining(['역병', '역병 · 트랩씬']));
    expect(g.items.filter((x) => x.title.startsWith('역병')).flatMap((x) => combos(x.card!))).toEqual([]);
  });

  const rule = (id: string, use: string | undefined, cls: number, fcr: number, more: Partial<Rule> = {}): Rule => ({
    id, tier: 'A', ...(use ? { use } : {}), target: { types: ['amul'], qualities: ['rare'] },
    wanted: [{ stat: 'item_addclassskills', param: cls, min: 2, best: 2 }, { stat: 'item_fastercastrate', min: fcr }], ...more,
  });
  const titles = (...rules: Rule[]) => group('레어 목걸이', 'type:amul:rare', rules).items.map((x) => x.title);

  it('용도가 없는 규칙', () => {
    expect(titles(rule('a', undefined, 1, 10), rule('b', undefined, 3, 8))).toHaveLength(2);
  });
  it('용도 뒤쪽만 다르면 선호가 있고 선호·메모가 완전히 같을 때만', () => {
    expect(titles(rule('a', '가 · 소서', 1, 10), rule('b', '가 · 팔라', 3, 8))).toEqual(['가 · 소서', '가 · 팔라']);
  });
  it('용도가 완전히 같으면 합친다', () => {
    expect(titles(rule('a', '가', 1, 10), rule('b', '가', 3, 8))).toEqual(['가']);
  });
});
