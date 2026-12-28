import { SPACED, type Card, type CardLine, type CardSlot } from '@jupjup/ui-core';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { cardSvg, readFont, svgDataUri, VISIBLE_HEIGHT } from './card-svg';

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
  const rows = [Array.from({ length: 4 }, () => ({ text: '번개 파수기 3+', tone: 'required' as const }))];
  const wide = cardSvg(font, { blocks: [{ kind: 'table', rows }] }, 432);
  expect(wide.width).toBe(432);
  expect(Number(/viewBox='0 0 ([\d.]+)/.exec(wide.svg)![1])).toBeGreaterThan(432);
});

it('줄여서 글자가 너무 작아지는 표는 칸 단위로 줄을 바꾸고, 내용은 그대로', () => {
  const cells = (n: number, text = '번개 파수기 3↑') => Array.from({ length: n }, () => ({ text, tone: 'required' as const }));
  const table = (rows: CardLine[][], head?: string[]) => cardSvg(font, { blocks: [{ kind: 'table', rows, ...(head ? { head } : {}) }] }, 432);
  const chars = (svg: string) => svg.match(/<use /g)!.length;
  const orb = table([[{ text: '냉기 *', tone: 'text' }, ...cells(7)]]);
  expect(orb.textSize).toBe(16);
  expect(orb.svg).toContain("viewBox='0 0 432 ");
  // 칸(조건)은 쪼개지 않는다: 첫 칸 + 조건 7개 = 글자 묶음 8개
  expect(orb.svg.match(/<g /g)).toHaveLength(8);
  expect(chars(orb.svg)).toBe(3 + 7 * 7);
  // 칸 제목이 있는 표는 열을 지키고 칸 안에서 나눈다. 수치는 앞말에 붙는다
  const dense = table([cells(5, '아주 긴 이름의 번개 파수기 기술 3↑')], ['가', '나', '다', '라', '마']);
  expect(dense.textSize).toBeGreaterThanOrEqual(12.6);
  expect(new Set([...dense.svg.matchAll(/<g transform='translate\(([\d.]+),/g)].map((m) => m[1])).size).toBe(5);
  // 화면을 넘을 만큼 길면 글자를 더 줄이되 70% 까지만
  const long = table(Array.from({ length: 12 }, () => cells(8)));
  expect(long.height).toBeGreaterThan(VISIBLE_HEIGHT);
  expect(long.textSize).toBeGreaterThanOrEqual(12.6);
});

it('고르는 묶음의 조합은 하나에 한 줄씩, 길면 상자 안에서 나눈다', () => {
  const card = (...texts: string[]): Card => ({ blocks: [{ kind: 'choice', title: '다음 중 하나', items: [], lines: texts.map((text) => ({ text, tone: 'required' as const })) }] });
  expect(heightOf(card('가', '나')) - heightOf(card('가'))).toBe(24);
  expect(heightOf(card('덫 3 + 번개 파수기 3 + '.repeat(4)))).toBeGreaterThan(heightOf(card('덫 3')));
  expect(cardSvg(font, card('덫 3 + 번개 파수기 3 + '.repeat(4)), 432).svg).toContain("viewBox='0 0 432 ");
});

it('화면을 넘는 카드만 작은 글자로, 내용은 그대로', () => {
  const card = (n: number): Card => ({ blocks: Array.from({ length: n }, () => line('힘 15')) });
  const sizes = (c: Card) => new Set([...cardSvg(font, c, 432).svg.matchAll(/scale\(([\d.]+)\)/g)].map((m) => Math.round(Number(m[1]) * font.unitsPerEm)));
  const chars = (c: Card) => cardSvg(font, c, 432).svg.match(/<use /g)!.length;
  // 한 줄 24 → 14줄까지 보통 크기
  expect(heightOf(card(14))).toBeLessThanOrEqual(VISIBLE_HEIGHT);
  expect(sizes(card(14))).toEqual(new Set([18]));
  expect(sizes(card(15))).toEqual(new Set([16]));
  expect(heightOf(card(20)) - heightOf(card(19))).toBe(20);
  expect(chars(card(20))).toBe(chars(card(1)) * 20);
});

it('글꼴에 없는 글자는 대체 글꼴로', () => {
  expect(cardSvg(font, { blocks: [line('가 — 나')] }, 432).svg).toMatch(/<text [^>]*>—<\/text>/);
});

it('글꼴에 등록만 되고 윤곽선이 빈 글자도 대체 글꼴로', () => {
  expect(font.charToGlyphIndex('갂')).toBeGreaterThan(0);
  const { svg } = cardSvg(font, { blocks: [line('가갂 나')] }, 432);
  expect([...svg.matchAll(/<text [^>]*>(.)<\/text>/g)].map((m) => m[1])).toEqual(['갂']);
  expect(svg.match(/<use /g)).toHaveLength(2);
});

it("극딮의 '딮': 윤곽선이 없어서 같은 글꼴의 '딥'(디) + '짚'(ㅍ) 조각으로, 폭은 '딥' 과 같게", () => {
  const { svg } = cardSvg(font, { blocks: [line('극딮 갑옷')] }, 432);
  expect(svg).not.toContain('<text');
  expect(svg.match(/<use /g)).toHaveLength(4);
  const contours = (char: string) => new RegExp(`<path id='g${char.codePointAt(0)}' d='([^']*)'`).exec(cardSvg(font, { blocks: [line(char)] }, 432).svg)![1]!.split(/(?=M)/);
  const [mine, body, final] = ['딮', '딥', '짚'].map(contours) as [string[], string[], string[]];
  expect(mine).toHaveLength(4);
  expect(mine.filter((c) => body.includes(c))).toHaveLength(2);
  expect(mine.filter((c) => final.includes(c))).toHaveLength(2);
  const positions = (text: string) => [...cardSvg(font, { blocks: [line(text)] }, 432).svg.matchAll(/<use [^>]* x='(\d+)'/g)].map((m) => m[1]);
  expect(positions('극딮 갑옷')).toEqual(positions('극딥 갑옷'));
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

it('그림 옆 이름: 그림 오른쪽에 왼쪽 맞춤으로, 그림이 없으면 보통 줄과 같다', () => {
  const beside = [line('마수', 'unique').line, { text: '업글 크루세이더 건틀릿 80~98 (98↑) · 에테 115~142', tone: 'hint' as const, spans: [{ text: '업글 크루세이더 건틀릿 ', tone: 'hint' as const }, { text: '80~98 (98↑)', tone: 'name' as const }, { text: ' · 에테 ', tone: 'hint' as const }, { text: '115~142', tone: 'text' as const }] }];
  const card: Card = { blocks: [{ kind: 'image', images: [{ id: 'glove', w: 2, h: 2 }], beside }] };
  const drawn = cardSvg(font, card, 432, undefined, (x) => x.id);
  const image = Number(/<image x='([\d.]+)'/.exec(drawn.svg)![1]);
  const xs = [...drawn.svg.matchAll(/<g transform='translate\(([\d.]+),/g)].map((m) => Number(m[1]));
  // 긴 줄은 " · " 에서 나뉘어 세 줄, 모두 같은 왼쪽 끝
  expect(xs).toHaveLength(3);
  expect(new Set(xs)).toEqual(new Set([image + 96 + 14]));
  // 세 줄은 그림 높이 안이라 카드가 그림보다 길어지지 않는다
  expect(drawn.height).toBe(cardSvg(font, { blocks: [{ kind: 'image', images: [{ id: 'glove', w: 2, h: 2 }] }] }, 432, undefined, (x) => x.id).height);
  expect(cardSvg(font, card, 432)).toEqual(cardSvg(font, { blocks: beside.map((l) => ({ kind: 'line' as const, line: l })) }, 432));
});

it('작은 글자(세트 보너스): 보통 줄보다 낮고 위에 선 하나', () => {
  const items = [{ text: '2개: 민첩 +15', tone: 'set' as const }];
  const small = (n: number): Card => ({ blocks: [line('가'), { kind: 'small', rows: Array.from({ length: n }, () => ({ items })) }] });
  const lineHeight = heightOf({ blocks: [line('가'), line('나')] }) - heightOf({ blocks: [line('가')] });
  expect(heightOf(small(2)) - heightOf(small(1))).toBeLessThan(lineHeight);
  expect(cardSvg(font, small(2), 432).svg.match(/<path d='M/g)).toHaveLength(1);
});

it('이어 쓰는 목록은 줄이 바뀌어도 쉼표를 남긴다', () => {
  const card: Card = { blocks: [{ kind: 'flow', items: ['버서커 액스', '페이즈 블레이드', '즈바이핸더', '콜로서스 블레이드'].map((text) => ({ text, tone: 'text' as const })) }] };
  const { svg, height } = cardSvg(font, card, 432);
  expect(height).toBeGreaterThan(heightOf({ blocks: [line('가')] }));
  const comma = /id='(g\d+)'/.exec(cardSvg(font, { blocks: [line(',')] }, 432).svg)![1];
  expect(svg.match(new RegExp(`href='#${comma}'`, 'g'))).toHaveLength(3);
});

describe('필수·선호 표', () => {
  const cell = (text: string, affix?: string) => ({ text, tone: 'required' as const, ...(affix ? { affix } : {}) });
  const xs = (svg: string) => [...svg.matchAll(/<g transform='translate\(([\d.]+),([\d.]+)\)/g)].map((m) => [Number(m[1]), Number(m[2])] as const);
  const table = (rows: CardSlot[]) => cardSvg(font, { blocks: [{ kind: 'slots', rows }] }, 432);

  it('선호가 없으면 선호 칸도 없다. 옵션 사이는 간격뿐 (기호 없음)', () => {
    const one = table([{ label: '접두', required: [{ cells: [cell('가'), cell('나')] }], preferred: [] }]);
    // 필수 제목 + 줄 이름 + 옵션 2개
    expect(xs(one.svg)).toHaveLength(4);
    const two = table([{ label: '접두', required: [{ cells: [cell('가')] }], preferred: [{ cells: [cell('나')] }] }]);
    expect(xs(two.svg)).toHaveLength(5);
    expect(one.svg).not.toContain(`id='g${','.codePointAt(0)}'`);
  });

  it('줄마다 선 하나, 폭 안에서 줄을 나누고 옵션은 빠지지 않는다', () => {
    const cells = Array.from({ length: 12 }, () => cell('신성한 충격', '맹독'));
    const { svg } = table([{ label: '접두', count: '1개', required: [{ cells }], preferred: [] }, { label: '소켓', required: [{ cells: [cell('2소켓')] }], preferred: [] }]);
    expect(svg.match(/stroke='#333333'/g)).toHaveLength(2);
    // 필수·접두·1개·소켓·2소켓 + (옵션 + 접사 이름) 12개
    expect(xs(svg)).toHaveLength(5 + 24);
    expect(svg).toContain("viewBox='0 0 432 ");
    for (const [x] of xs(svg)) expect(x).toBeLessThan(432 - 18);
  });

  it('다른 용도: 제목 → 이름 → 필요한 옵션 → 선호, 왼쪽 맞춤', () => {
    const { svg } = cardSvg(font, { blocks: [{ kind: 'uses', title: '다른 용도', items: [{ name: '체라링', required: cell('패캐 10'), preferred: { label: '선호 추가', cells: [cell('파레 30')] } }] }] }, 432);
    const at = xs(svg);
    expect(at).toHaveLength(5);
    expect(new Set(at.slice(0, 4).map(([x]) => x)).size).toBe(1);
  });
});

it('비교표의 간격으로 띄운 옵션은 넘치면 옵션 사이에서 줄을 나눈다', () => {
  const options = ['회색곰 소환 3', '울버린의 심장 3', '번개 숙련 3', '연쇄 번개 3', '운석 낙하 3', '2소켓(L)'];
  const table = (text: string) => cardSvg(font, { blocks: [{ kind: 'table', rows: [[{ text, tone: 'required' }, { text: '사냥 극뎀 방패', tone: 'text' }]] }] }, 432).svg;
  const count = (svg: string) => [...svg.matchAll(/<g transform=/g)].length;
  // 줄 수 = 글자 묶음 수 - 용도 칸. 한 줄이면 2묶음
  expect(count(table(options[0]!))).toBe(2);
  const wrapped = count(table(options.join(SPACED)));
  expect(wrapped).toBeGreaterThan(2);
  expect(wrapped).toBeLessThanOrEqual(options.length + 1);
});

it('앞 줄에 딸린 메모("- …")는 줄표 없이 한 단 들여 쓴다', () => {
  const at = (items: string[]) => [...cardSvg(font, { blocks: [{ kind: 'notes', items }] }, 432).svg.matchAll(/<g [^>]*translate\(([\d.]+)/g)].map((m) => Number(m[1]));
  const [plain, sub] = [at(['가', '나']), at(['가', '- 나'])];
  expect(sub).toHaveLength(plain.length);
  expect(sub.at(-1)!).toBeGreaterThan(plain.at(-1)!);
});
