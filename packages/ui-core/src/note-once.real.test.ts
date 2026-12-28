import { bundledCatalog } from '@jupjup/core/bundled';
import { typeLabel, type DisplayMode, type TypeNote } from '@jupjup/core';
import { expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import { comboRules } from './combo-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen, noteLines, noteOutline } from './appraise-screen';
import { joinLabels, noteKey } from './item-card';
import type { Card, ResultItem } from './layout';

const catalog = bundledCatalog();
const typeNotes = notes as TypeNote[];
const screen = (query: string, mode: DisplayMode = 'ko') => appraiseScreen(catalog, { query, rules: userRules, notes: typeNotes, mode });
const memo = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));
const detailMemo = (x: ResultItem) =>
  x.detail.filter((s) => s.role === 'notes').flatMap((s) => s.rows).flatMap((r) => [...noteLines(r.text), ...(r.children ?? []).map((c) => c.text)]);

/** 규칙 메모와 종류 공통 메모의 문장 전부 */
const sentences = [
  ...new Set([...userRules.flatMap((r) => noteLines(r.note)), ...typeNotes.flatMap((n) => { const o = noteOutline(n.note); return [...noteLines(o.head), ...o.items]; })].map(noteKey)),
];
/** 같은 문장이 두 번 이상 나오고 그중 하나가 카드 전체 메모(앞에 조합 이름이 없음)인 것 */
function repeated(items: string[]): string[] {
  const keys = items.map(noteKey);
  return sentences.filter((s) => {
    const labeled = keys.filter((k) => k !== s && `${k}/`.includes(`:${s}/`)).length;
    const whole = keys.filter((k) => k === s).length;
    return whole > 1 || (whole === 1 && labeled > 0);
  });
}

it('같은 문장은 카드·상세에 한 번만 (전체 규칙)', () => {
  const quality: Record<string, string> = { magic: '매직', rare: '레어', crafted: '크래프트', normal: '노멀', superior: '상급', set: '세트', unique: '유니크' };
  const queries = new Set(userRules.flatMap((r) => {
    const names = [...(r.target.types ?? []).map((c) => typeLabel(catalog, c).ko), ...(r.target.bases ?? []).slice(0, 3).map((c) => catalog.base(c)!.name.ko)];
    return names.flatMap((n) => (r.target.qualities ?? []).map((q) => `${quality[q]} ${n}`));
  }));
  const found = new Set<string>();
  let cards = 0;
  for (const q of queries)
    for (const g of screen(q).groups)
      for (const x of g.items) {
        cards++;
        for (const s of [...repeated(memo(x.card!)), ...repeated(detailMemo(x))]) found.add(`${g.header.title} > ${x.title}: ${s}`);
      }
  expect(cards).toBeGreaterThan(300);
  expect([...found]).toEqual([]);
});

it('띄어쓰기만 다른 문장·조합 이름이 붙은 문장도 전체 메모에 있으면 뺀다 (매직 바바 투구)', () => {
  const items = appraiseScreen(catalog, { query: '매직 바바 뚜껑', rules: comboRules, notes: typeNotes, mode: 'ko' }).groups[0]!.items;
  expect(items.length).toBeGreaterThan(3);
  for (const x of items) expect(memo(x.card!).join('\n').split('슬레이어 가드').length - 1, x.title).toBe(1);
});

it('조합 이름이 붙은 메모는 전체 메모에 없으면 남는다', () => {
  const buff = appraiseScreen(catalog, { query: '매직 클러', rules: comboRules, notes: typeNotes, mode: 'ko' }).groups[0]!.items.find((x) => x.title === '버프 클러')!;
  expect(memo(buff.card!)).toContainEqual(expect.stringMatching(/^그림자 단련 3 \+ 흐리기 3↑: 2솟이면 독깎 주얼작으로 맹독 데미지 극대화/));
});

it('이름만 다르고 내용이 같은 문장은 이름을 이어 한 줄로 (노멀 클로)', () => {
  const lines = screen('노멀 클로').groups.flatMap((g) => g.items).flatMap((x) => memo(x.card!)).filter((m) => /(번개 파수기|무기 막기).*: 1티어/.test(m));
  expect(lines.length).toBeGreaterThan(0);
  expect(new Set(lines)).toEqual(new Set(['번개 파수기·무기 막기: 1티어']));
  expect(joinLabels(['가: 인정', '문장', '나: 다름', '다: 인정.', '인정'])).toEqual(['가·다: 인정', '문장', '나: 다름', '인정']);
  expect(joinLabels(['가 + 나: 인정', '다: 인정'])).toEqual(['가 + 나, 다: 인정']);
});

it.each(['ko', 'both'] as const)('색이 바뀌어 룩용이라는 말은 카드에 한 번만 (함성검, %s)', (mode) => {
  const items = screen('매직 검', mode).groups[0]!.items.filter((x) => memo(x.card!).some((m) => /색/.test(m)));
  expect(items).toHaveLength(1);
  expect(memo(items[0]!.card!)).toEqual(['색상 변경에 따른 룩용', '에테 선호']);
});

it('양손 도끼·망치 메모는 양손 베이스를 볼 때만 (사용자 2026-12-28)', () => {
  const found = (query: string) => JSON.stringify(screen(query, 'ko').groups);
  const text = (id: string) => (notes as TypeNote[]).find((n) => n.id === id)!.note;
  expect(text('magic-2h-axe-none')).toBeTruthy();
  const has = (query: string) => /양손/.test(found(query));
  for (const q of ['매직 도끼', '매직 망치', '매직 버서커 액스']) expect(has(q), q).toBe(false);
  expect(has('매직 배틀 액스')).toBe(true);
});
