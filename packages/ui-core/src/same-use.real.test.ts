import { bundledCatalog } from '@jupjup/core/bundled';
import type { DisplayMode, Rule, TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import type { Card } from './layout';

const catalog = bundledCatalog();
const group = (query: string, key: string, rules: Rule[] = userRules, mode: DisplayMode = 'ko') =>
  appraiseScreen(catalog, { query, rules, notes: rules === userRules ? (notes as TypeNote[]) : [], mode }).groups.find((g) => g.key === key)!;
const cardOf = (g: ReturnType<typeof group>, title: string) => g.items.find((x) => x.title === title)!.card!;
const combos = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'choice' ? (b.lines ?? []).map((x) => x.text) : []));
const flows = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'flow' ? [b.items.map((x) => x.text).join(', ')] : []));
const memo = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));
const rows = (g: ReturnType<typeof group>) => g.compare!.card.blocks.flatMap((b) => (b.kind === 'table' ? b.rows.map((r) => r.map((x) => x.text)) : []));

describe('같은 용도는 카드 한 장', () => {
  it('크래프트 목걸이: 직업만 다른 광패아뮬 8개 → 한 장, 선호·메모는 한 번', () => {
    const g = group('크래프트 목걸이', 'type:amul:crafted');
    expect(g.items.map((x) => [x.title, x.subtitle])).toEqual([['광패아뮬', '캐스터 + 다음 중 하나'], ['삥 아뮬', '캐스터 + 마흡 (8) + 삥 80']]);
    const c = cardOf(g, '광패아뮬');
    expect(combos(c)).toEqual(['바바 2 + 패캐 15~20', '어쌔 2 + 패캐 17~20', '아마·드루 2 + 패캐 19~20', '네크·팔라·소서·워록 2 + 패캐 20']);
    expect(c.blocks.flatMap((b) => (b.kind === 'line' && b.line.tone === 'preferred' ? [b.line.text] : []))).toHaveLength(5);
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
    const g = group('매직 클러', 'type:h2h2:magic');
    expect(g.items).toHaveLength(9);
    const buff = cardOf(g, '버프 클러');
    expect(combos(buff)).toEqual(['그림자 단련 3 + 흐리기 3↑', '어쌔신 기술 2 + 흐리기 3↑', '그림자 단련 3 + 흐리기 2↑']);
    expect(flows(buff)).toEqual(['선호 (흐리기 3↑): 맹독 3↑, 2소켓']);
    expect(memo(buff)).toContain('스왑해서 흐리기 레벨을 올리는 PK 용도');
    expect(memo(buff).filter((x) => x.includes('착용 요구 힘') || x.includes('최고 클러'))).toEqual([expect.stringMatching(/^그림자 단련 3 \+ 흐리기 3↑: /)]);
    const trap = cardOf(g, '극트랩씬');
    expect(combos(trap)).toEqual(['덫 3 + 번개 파수기 3↑', '어쌔신 기술 2 + 번개 파수기 3↑', '덫 3 + 번개 파수기 2↑']);
    expect(flows(trap)).toEqual(['선호 (번개 파수기 3↑): 공속 40']);
  });

  it('매직 셉터 피스트딘: 공통 선호만 따로, 메모는 천상의 주먹 3 조합 것으로', () => {
    const g = group('매직 셉터', 'type:scep:magic');
    expect(g.items).toHaveLength(3);
    const c = cardOf(g, '피스트딘');
    expect(combos(c)).toEqual(['전투 기술 3 + 천상의 주먹 3↑', '팔라딘 기술 2 + 천상의 주먹 3↑', '전투 기술 3 + 천상의 주먹 2↑']);
    expect(c.blocks.flatMap((b) => (b.kind === 'line' && b.line.tone === 'preferred' ? [b.line.text] : []))).toEqual(['2소켓(L)']);
    expect(flows(c)).toEqual([expect.stringMatching(/^선호 \(천상의 주먹 3↑\): 속죄, 선고, /)]);
    expect(memo(c)).toEqual([expect.stringMatching(/^천상의 주먹 3↑: 피스트는 3 필수/)]);
  });

  it('대표 조건이 없던 묶음(다음 중 하나)은 후보마다 조합 하나 (삥바바)', () => {
    const c = cardOf(group('매직 바바 뚜껑', 'type:phlm:magic'), '삥바바');
    expect(combos(c)).toEqual(['함성 3 + 아이템 발견 3↑', '바바리안 기술 2 + 아이템 발견 3↑', '3소켓 + 피 100']);
    expect(flows(c)).toEqual(['선호 (3소켓 + 피 100): 아이템 발견 3↑']);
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
    expect(g.items).toHaveLength(13);
    expect(g.items.map((x) => x.title)).toEqual(expect.arrayContaining(['역병', '역병 · 트랩씬']));
    expect(g.items.flatMap((x) => combos(x.card!))).toEqual([]);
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
