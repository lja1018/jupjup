import { validateRules, type DisplayMode, type TypeNote } from '@jupjup/core';
import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { storedRules, userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { compareRows } from './card-text.test-helper';
import type { Card } from './layout';

const catalog = bundledCatalog();
const jewel = (query: string, mode: DisplayMode = 'ko', rules = userRules) =>
  appraiseScreen(catalog, { query, rules, notes: notes as TypeNote[], mode }).groups.find((g) => g.key === 'type:jewl:rare');
const plain = (x: string) => x.replaceAll('\u00a0', ' ');
/** [왼쪽, 오른쪽 줄들…] */
const table = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'slots' ? b.rows.map((r) => [plain(r.heads![0]!.text), ...r.required.map((l) => l.cells.map((x) => x.text).join('   '))]) : []));
const HEAVEN = [
  ['패힛 7', '올레 10   힘 9   민 9', '단일레지 30   힘 9   민 9', '올레 10   단일레지 40   힘 9', '올레 10   단일레지 40   민 9', '올레 10   힘 9   피 8'],
  ['올레 10   힘 9   민 9', '단일레지 40', '라회 4'],
];
const BATTLE = [['증뎀 30   어레 60', '힘 9   민 9', '힘 9   리콰 -15%']];

describe('레어 주얼 (사용자 2026-12-31)', () => {
  it('용도마다 카드 한 장: 왼쪽 = 필수, 오른쪽 = 조합. 수치는 최대치만', () => {
    const { items } = jewel('레어 주얼')!;
    expect(items.map((x) => [x.title, x.subtitle, x.accessories[0]!.text])).toEqual([['천상 주얼', '캐스터/PVM·PK 범용', '7종'], ['전투 주얼', '물리/PK용', '2종']]);
    expect(items.map((x) => table(x.card!))).toEqual([HEAVEN, BATTLE]);
  });
  it('쓰임새는 이름과 한 줄에, 메모 칸은 없다', () => {
    const cards = jewel('레어 주얼')!.items.map((x) => x.card!);
    expect(cards.map((c) => c.blocks.map((b) => b.kind))).toEqual([['image', 'line', 'slots'], ['image', 'line', 'slots']]);
    expect(cards.flatMap((c) => c.blocks.flatMap((b) => (b.kind === 'line' ? [b.line.spans!.map((s) => s.text)] : [])))).toEqual([['천상 주얼', ' 캐스터/PVM·PK 범용'], ['전투 주얼', ' 물리/PK용']]);
  });
  it('전체 비교에 모든 조합, 되풀이되는 용도와 왼쪽은 한 번만', () => {
    const { compare } = jewel('레어 주얼')!;
    expect(compare!.count).toBe('2가지');
    const rows = compareRows(compare!.card);
    expect(rows).toHaveLength(9);
    expect(rows.filter((r) => r[1])).toEqual([
      ['천상 주얼', '패힛 7', '올레 10   힘 9   민 9'],
      ['', '올레 10   힘 9   민 9', '단일레지 40'],
      ['전투 주얼', '증뎀 30   어레 60', '힘 9   민 9'],
    ]);
  });
  it('이름·옵션으로 찾는다', () => {
    for (const q of ['천상 주얼', '천상주얼']) expect(jewel(q)!.items.map((x) => table(x.card!)), q).toEqual([HEAVEN]);
    for (const q of ['전투 주얼', '전투주얼']) expect(jewel(q)!.items.map((x) => table(x.card!)), q).toEqual([BATTLE]);
    expect(jewel('레어 패힛 주얼')!.items.map((x) => table(x.card!))).toEqual([[HEAVEN[0]]]);
  });
  it('병기 모드도 표는 한글만, 영어는 공식 문구라 저항을 합치지 않는다', () => {
    expect(jewel('레어 주얼', 'both')!.items.map((x) => table(x.card!))).toEqual([HEAVEN, BATTLE]);
    expect(table(jewel('레어 주얼', 'en')!.items[1]!.card!)).toHaveLength(1);
    expect(table(jewel('레어 주얼', 'en')!.items[0]!.card!)[0]).toHaveLength(15);
  });
  it('모든 조합이 실제로 붙는다', () => {
    expect(validateRules(catalog, userRules.filter((r) => r.id.startsWith('rare-jewel')))).toEqual([]);
  });
  it('앱이 넘기는 저장된 규칙(펼치기 전)으로도 같다', () => {
    expect(jewel('레어 주얼', 'ko', storedRules)).toEqual(jewel('레어 주얼'));
  });
  it('용도가 없는 규칙이 섞이면 빠지지 않게 보통 카드로', () => {
    const extra = { id: 'x', target: { types: ['jewl'], qualities: ['rare' as const] }, wanted: [{ stat: 'maxhp', min: 8, best: 8 }], tier: 'A' as const };
    expect(jewel('레어 주얼', 'ko', [...userRules, extra])!.items.some((x) => x.title.includes('피 8'))).toBe(true);
  });
});
