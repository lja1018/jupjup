import type { Card, CardLine } from '@jupjup/ui-core';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { cardSvg, readFont, svgDataUri } from './card-svg';

const file = readFileSync(new URL('../../../packages/ui-core/fonts/Maplestory OTF Light.otf', import.meta.url));
const font = readFont(file);
const line = (text: string, tone: CardLine['tone'] = 'text') => ({ kind: 'line' as const, line: { text, tone } });
const heightOf = (card: Card, width = 432) => cardSvg(font, card, width).height;

it('글꼴은 배포된 원본 그대로 (수정·변환 금지)', () => {
  expect(createHash('sha256').update(file).digest('hex')).toBe('0a10e5e4c5f4ab03e86d53aed2c363a472e30aba87c412955ce5a8ce8a161e87');
});

it('같은 글자는 윤곽선을 한 번만 넣고, 글꼴 파일은 넣지 않는다', () => {
  const { svg } = cardSvg(font, { blocks: [line('가가가')] }, 432);
  expect(svg.match(/<path id=/g)).toHaveLength(1);
  expect(svg.match(/<use /g)).toHaveLength(3);
  expect(svg).not.toContain('font-face');
});

it('긴 줄은 나누고, 넓은 표는 폭에 맞춰 줄인다', () => {
  expect(heightOf({ blocks: [line('공속이 빠른 그레이터 탤런 / 루닉 탤런 류 선호 그레이터 탤런이 더 선호')] })).toBeGreaterThan(heightOf({ blocks: [line('짧은 줄')] }));
  const rows = [Array.from({ length: 8 }, () => ({ text: '번개 파수기 3+', tone: 'required' as const }))];
  const wide = cardSvg(font, { blocks: [{ kind: 'table', rows }] }, 432);
  expect(wide.width).toBe(432);
  expect(Number(/viewBox='0 0 ([\d.]+)/.exec(wide.svg)![1])).toBeGreaterThan(432);
});

it('글꼴에 없는 글자는 대체 글꼴로', () => {
  expect(cardSvg(font, { blocks: [line('가 — 나')] }, 432).svg).toMatch(/<text [^>]*>—<\/text>/);
});

it('마크다운 이미지 주소: 공백·괄호 없이, 풀면 원래 SVG', () => {
  const { svg } = cardSvg(font, { blocks: [line('피 60(20점) & — 100%')] }, 432, '안내');
  const uri = svgDataUri(svg);
  expect(uri).not.toMatch(/[\s()<>"]/);
  expect(decodeURIComponent(uri.slice(uri.indexOf(',') + 1))).toBe(svg);
});

it('아이템 그림: 이름 위 가운데에 넣고, 파일이 없으면 자리도 두지 않는다', () => {
  const named: Card = { blocks: [line('샤코')] };
  const card: Card = { blocks: [{ kind: 'image', images: [{ id: 'cap', w: 2, h: 2 }] }, ...named.blocks] };
  const { svg, height } = cardSvg(font, card, 432, undefined, (x) => `data:image/png;base64,${x.id}`);
  expect(svg).toContain("<image x='168' y='14' width='96' height='96' href='data:image/png;base64,cap'/>");
  const rings: Card = { blocks: [{ kind: 'image', images: ['a', 'b'].map((id) => ({ id, w: 1, h: 1 })) }] };
  expect([...cardSvg(font, rings, 432, undefined, (x) => x.id).svg.matchAll(/<image x='([\d.]+)'/g)].map((m) => m[1])).toEqual(['164', '219']);
  expect(height).toBeGreaterThan(heightOf(named) + 96);
  expect(cardSvg(font, card, 432, undefined, () => undefined)).toEqual(cardSvg(font, named, 432));
});

it("'다음 중 하나' 묶음: 제목을 단 상자 하나로 감싸고, 줄이 바뀌어도 상자는 하나", () => {
  const choice = (n: number): Card => ({ blocks: [{ kind: 'choice', title: '다음 중 하나', items: Array.from({ length: n }, () => ({ text: '번개 저항 (11)', tone: 'required' as const })) }] });
  const boxes = (card: Card) => [...cardSvg(font, card, 432).svg.matchAll(/<rect [^>]*height='([\d.]+)' rx='4'/g)].map((m) => Number(m[1]));
  expect(boxes(choice(1))).toHaveLength(1);
  expect(boxes(choice(9))).toHaveLength(1);
  expect(boxes(choice(9))[0]).toBeGreaterThan(boxes(choice(1))[0]! + 30);
});

it("'다음 중 하나' 의 색 묶음은 이름을 붙여 묶음마다 새 줄로, 상자는 그대로 하나", () => {
  const item = (text: string) => ({ text, tone: 'required' as const });
  const card = (groups?: { label: string; items: CardLine[] }[]): Card => ({ blocks: [{ kind: 'choice', title: '다음 중 하나', items: [item('내회')], ...(groups ? { groups } : {}) }] });
  const grouped = card([{ label: 'Crystal Red', items: [item('라흡'), item('마흡')] }, { label: 'Black', items: [item('맥뎀')] }]);
  const { svg, height } = cardSvg(font, grouped, 432);
  expect(svg.match(/rx='4'/g)).toHaveLength(1);
  const lineHeight = heightOf({ blocks: [line('가'), line('나')] }) - heightOf({ blocks: [line('가')] });
  expect(height).toBe(heightOf(card()) + 2 * lineHeight);
});
