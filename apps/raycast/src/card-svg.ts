import type { ItemImage } from '@jupjup/core';
import { CARD_COLOR as COLOR, ETHEREAL_OPACITY, IMAGE_GAP, imageSize, type Card, type CardLine, type CardTone } from '@jupjup/ui-core';
import { parse, Path, type Font } from 'opentype.js';

/**
 * 카드(@jupjup/ui-core) → SVG. Raycast 상세는 글꼴·색·배치를 정할 수 없어서 본문을 이미지로 그린다.
 * 글꼴을 SVG 에 통째로 넣으면 장마다 0.9MB 라, 원본 글꼴 파일에서 글자 윤곽선을 읽어 쓴 글자만 path 로 그린다.
 */

/** 밝은 테마에서도 게임 상자처럼 검게 (반투명이면 회색으로 뜬다) */
const BOX = '#020202';
const BORDER = '#3d3d3d';
/** 카드 테두리보다 밝게 — 어느 옵션까지 한 묶음인지 먼저 보이게 */
const CHOICE_BORDER = '#6b6b6b';

/** Raycast 상세 칸에 스크롤 없이 보이는 높이 */
export const VISIBLE_HEIGHT = 370;
/** 글자 크기·줄 높이. note = 참고 메모와 '다음 중 하나' 제목, small = 세트 보너스, gap = gap 조각의 높이 */
interface TextSize {
  size: number;
  line: number;
  note: { size: number; line: number };
  small: { size: number; line: number };
  gap: number;
}
const NORMAL: TextSize = { size: 18, line: 24, note: { size: 16, line: 23 }, small: { size: 16, line: 21 }, gap: 12 };
/** NORMAL 로 그려서 화면을 넘는 카드만 이 크기로 — 내용은 빼지 않는다 (사용자 2026-12-25, 시안 1안) */
const COMPACT: TextSize = { size: 16, line: 20, note: { size: 15, line: 19 }, small: { size: 15, line: 18 }, gap: 8 };
const HINT_SIZE = 16;
const SPACING = 0.3;
/** 상자 안 여백. 글자가 위로 떠 보여서 위를 더 크게 */
const PAD = { x: 18, top: 11, bottom: 9 };
const TABLE = { top: 6, bottom: 10, useGap: 26, gap: 20, /** 칸 제목이 있는 큰 표 (폭이 모자라 줄여 그리므로 덜 줄게) */ dense: 14 };
const FOOTER = { top: 5, bottom: 2 };
/** 아이템 그림 위아래 여백, beside = 오른쪽 이름과의 사이 */
const IMAGE = { top: 3, bottom: 8, beside: 14 };
/** 세트 보너스: 선 위아래 여백 */
const SMALL = { above: 6, top: 4 };
/** '다음 중 하나' 상자: 제목은 위 테두리 가운데에 걸친다. out = 글자 영역보다 바깥으로 나가는 폭 */
const CHOICE = { margin: 5, title: 22, bottom: 5, out: 8 };
/** 참고 메모: 옵션보다 작고 흐리게, 왼쪽 맞춤 */
const NOTE = { top: 8, bottom: 1, bullet: '· ' };

/** 원본 글꼴 파일 → 글꼴 */
export function readFont(file: Uint8Array): Font {
  return parse(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
}

/** 두 글자의 윤곽선 조각 → 한 글자 */
function composed(font: Font, [body, final]: [string, string]): Path {
  const upem = font.unitsPerEm;
  const pieces = (char: string, isFinal: boolean) => {
    const contours: Path['commands'][] = [];
    for (const c of font.charToGlyph(char).getPath(0, 0, upem).commands) {
      if (c.type === 'M') contours.push([]);
      contours.at(-1)!.push(c);
    }
    return contours.filter((cs) => {
      const ys = cs.flatMap((c) => (c.type === 'Z' ? [] : [c.y]));
      return (Math.min(...ys) + Math.max(...ys)) / 2 > FINAL_TOP * upem === isFinal;
    });
  };
  const path = new Path();
  path.commands = [...pieces(body, false), ...pieces(final, true)].flat();
  return path;
}

interface Glyph {
  /** 윤곽선 (빈칸은 ''). 없으면 글꼴로 그릴 수 없는 글자 (대체 글꼴로 쓴다) */
  outline?: string;
  char: string;
  advance: number;
}

/**
 * 글꼴에 윤곽선이 없는 글자 중 화면에 나오는 것: 같은 글꼴의 두 글자에서 [받침 위, 받침] 윤곽선을 가져와 겹쳐 그린다 — 시스템 글꼴은 가늘고 각져서 안 어울린다.
 * 글꼴 파일은 그대로다. 지금 나오는 글자는 '딮' 하나뿐이라 이것만, 새로 생기면 한 줄 추가 (사용자 2026-12-25). 폭은 첫 글자를 따른다
 */
const PIECES: Record<string, [body: string, final: string]> = { 딮: ['딥', '짚'] };
/** 받침과 그 위를 가르는 높이 (em 비율, 기준선이 0 이고 위가 음수): 윤곽선의 세로 가운데가 이보다 아래면 받침 */
const FINAL_TOP = -0.2;

const FALLBACK = "-apple-system,'Apple SD Gothic Neo','Segoe UI','Malgun Gothic',sans-serif";
const escape = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const round = (n: number) => Math.round(n * 100) / 100;

export interface CardImage {
  svg: string;
  width: number;
  height: number;
}

/**
 * 카드 그림. 화면(VISIBLE_HEIGHT)을 넘으면 작은 글자로 다시 그린다
 * @param width 이미지 폭. 상자는 그 안에서 가운데, 긴 줄은 이 폭에 맞춰 나누고 표가 더 넓으면 전체를 줄인다
 * @param imageUri 그림 → data URI (색을 입혀서). 없으면 그림 없이 그린다
 * @param hint 상자 아래 안내 줄 (플러그인마다 조작이 달라서 밖에서 정한다)
 */
export function cardSvg(font: Font, card: Card, width: number, hint?: string, imageUri?: (image: ItemImage) => string | undefined): CardImage {
  const image = drawCard(NORMAL, font, card, width, hint, imageUri);
  return image.height > VISIBLE_HEIGHT ? drawCard(COMPACT, font, card, width, hint, imageUri) : image;
}

function drawCard({ size: SIZE, line: LINE, note, small, gap }: TextSize, font: Font, card: Card, width: number, hint?: string, imageUri?: (image: ItemImage) => string | undefined): CardImage {
  const upem = font.unitsPerEm;
  const ascent = font.ascender;
  const descent = font.descender;

  const outlines = new Map<string, string>();
  const outline = (char: string): string => {
    let d = outlines.get(char);
    if (d === undefined) {
      const pieces = PIECES[char];
      const path = pieces ? composed(font, pieces) : font.charToGlyph(char).getPath(0, 0, upem);
      outlines.set(char, (d = path.toPathData(0)));
    }
    return d;
  };
  const glyphs = (text: string): Glyph[] =>
    [...text].map((char) => {
      const index = font.charToGlyphIndex(PIECES[char]?.[0] ?? char);
      // 이 글꼴은 한글 11,172자를 모두 등록해 두었지만 8,693자(딮·갂 …)는 윤곽선이 비어 있다 → 번호만 보지 말고 윤곽선까지 있어야 '있는 글자'
      if (index && (!char.trim() || outline(char))) return { outline: outline(char), char, advance: font.glyphs.get(index).advanceWidth ?? upem };
      return { char, advance: char === '\u00a0' ? upem * 0.3 : char === '–' ? upem * 0.55 : upem };
    });
  const widthOf = (text: string, size = SIZE) => glyphs(text).reduce((w, g) => w + (g.advance * size) / upem + SPACING, 0);

  const used = new Set<string>();
  const idOf = (char: string) => `g${char.codePointAt(0)}`;
  /** 글자 한 줄. x = 왼쪽, top = 줄의 위 */
  const draw = (text: string, x: number, top: number, color: string | string[], size = SIZE, line = LINE): string => {
    const scale = size / upem;
    const baseline = top + (line - (ascent - descent) * scale) / 2 + ascent * scale;
    let at = 0;
    const parts = glyphs(text).map((g, i) => {
      const own = Array.isArray(color) && color[i] !== color[0] ? ` fill='${color[i]}'` : '';
      const px = Math.round(at);
      at += g.advance + SPACING / scale;
      if (g.outline === undefined) return g.char.trim() ? `<text x='${px}'${own} font-size='${upem}' font-family="${FALLBACK}" textLength='${g.advance}' lengthAdjust='spacingAndGlyphs'>${escape(g.char)}</text>` : '';
      if (!g.outline) return '';
      used.add(g.char);
      return `<use href='#${idOf(g.char)}' x='${px}'${own}/>`;
    });
    return `<g transform='translate(${round(x)},${round(baseline)})scale(${scale})' fill='${Array.isArray(color) ? color[0] : color}'>${parts.join('')}</g>`;
  };

  /** 낱말 단위로 줄 나누기. 한 낱말이 폭을 넘으면 글자 단위로 */
  const wrap = (words: string[], max: number, size = SIZE): string[] => {
    const out: string[] = [];
    let line = '';
    for (const word of words) {
      const next = line ? `${line} ${word}` : word;
      if (widthOf(next, size) <= max) {
        line = next;
        continue;
      }
      if (line) out.push(line);
      line = '';
      for (const ch of word) {
        if (line && widthOf(line + ch, size) > max) {
          out.push(line);
          line = '';
        }
        line += ch;
      }
    }
    if (line) out.push(line);
    return out;
  };

  // 표 폭 먼저: 표는 줄을 나누지 않고, 넘치면 전체를 줄인다
  const tables = card.blocks.flatMap((b) => {
    if (b.kind !== 'table') return [];
    const rows = [...(b.head ? [b.head.map((text) => ({ text, tone: 'hint' as const }))] : []), ...b.rows];
    const cols = Array.from({ length: Math.max(...rows.map((r) => r.length)) }, (_, i) => Math.max(0, ...rows.map((r) => widthOf(r[i]?.text ?? ''))));
    const starts = cols.map((_, i) => cols.slice(0, i).reduce((x, w, j) => x + w + (b.head ? TABLE.dense : j ? TABLE.gap : TABLE.useGap), 0));
    return [{ block: b, rows, starts, width: starts.at(-1)! + cols.at(-1)! }];
  });
  const tableWidth = Math.max(0, ...tables.map((x) => x.width));
  const room = Math.max(width - 2 * PAD.x - 2, tableWidth);

  const body: string[] = [];
  const placed: { text: string; tone: CardTone; top: number; size: number; line?: number; /** 가운데에서 떨어진 왼쪽 끝 (없으면 가운데 맞춤) */ left?: number; colors?: string[] }[] = [];
  let y = PAD.top;
  let inner = tableWidth;
  const center = (text: string, tone: CardTone, colors?: string[]) => {
    placed.push({ text, tone, top: y, size: SIZE, ...(colors ? { colors } : {}) });
    inner = Math.max(inner, widthOf(text));
    y += LINE;
  };
  const notesAt: { text: string; first: boolean; top: number }[] = [];
  /** left = 가운데에서 떨어진 거리 */
  const images: { href: string; left: number; top: number; width: number; height: number; opacity?: number }[] = [];
  const rules: number[] = [];
  const choices: { title: string; top: number; bottom: number }[] = [];
  const tablesAt: { table: (typeof tables)[number]; top: number }[] = [];
  for (const b of card.blocks) {
    if (b.kind === 'image') {
      const row = b.images.flatMap((x) => {
        const href = imageUri?.(x);
        return href ? [{ href, ...imageSize(x) }] : [];
      });
      if (!row.length) {
        for (const l of b.beside ?? []) colored(l, room).forEach((x) => center(x.text, l.tone, x.colors));
        continue;
      }
      y += IMAGE.top;
      const rowWidth = row.reduce((w, x) => w + x.width + IMAGE_GAP, -IMAGE_GAP);
      const beside = (b.beside ?? []).flatMap((l) => colored(l, room - rowWidth - IMAGE.beside).map((x) => ({ ...x, tone: l.tone })));
      const total = rowWidth + (beside.length ? IMAGE.beside + Math.max(...beside.map((x) => widthOf(x.text))) : 0);
      const imageHeight = Math.max(...row.map((x) => x.height));
      const height = Math.max(imageHeight, beside.length * LINE);
      beside.forEach((x, i) => placed.push({ ...x, top: y + (height - beside.length * LINE) / 2 + i * LINE, size: SIZE, left: -total / 2 + rowWidth + IMAGE.beside }));
      let left = -total / 2;
      for (const x of row) {
        images.push({ ...x, left, top: y + (height - imageHeight) / 2, ...(b.ethereal ? { opacity: ETHEREAL_OPACITY } : {}) });
        left += x.width + IMAGE_GAP;
      }
      inner = Math.max(inner, total);
      y += height + IMAGE.bottom;
    } else if (b.kind === 'line') {
      for (const x of colored(b.line, room)) center(x.text, b.line.tone, x.colors);
    } else if (b.kind === 'flow') flowLines(b.items, tableWidth ? Math.max(Math.min(room, tableWidth), 280) : room, b.sep ?? ', ').forEach((l) => center(l.text, b.items[0]!.tone, l.colors));
    else if (b.kind === 'choice') {
      const top = y + CHOICE.margin;
      y = top + CHOICE.title;
      inner = Math.max(inner, widthOf(b.title, note.size) + 40);
      const flow = (items: CardLine[]) => flowLines(items, room - widthOf(','), ', ').forEach((l) => center(l.text, items[0]!.tone, l.colors));
      flow(b.items);
      for (const line of b.lines ?? []) for (const x of colored(line, room)) center(x.text, line.tone, x.colors);
      for (const { label, items } of b.groups ?? [])
        flow(items.map((x, i) => (i ? x : { ...x, text: `${label}: ${x.text}`, spans: [{ text: `${label}: `, tone: 'text' }, ...(x.spans ?? [{ text: x.text, tone: x.tone }])] })));
      y += CHOICE.bottom;
      choices.push({ title: b.title, top: top + CHOICE.title / 2, bottom: y });
      y += CHOICE.margin;
    } else if (b.kind === 'small') {
      y += SMALL.above;
      rules.push(y);
      y += 1 + SMALL.top;
      for (const { items, sep = ', ' } of b.rows) {
        for (const l of flowLines(items, room - widthOf(sep.trimEnd(), small.size), sep, small.size)) {
          placed.push({ text: l.text, tone: items[0]!.tone, top: y, size: small.size, line: small.line, colors: l.colors });
          inner = Math.max(inner, widthOf(l.text, small.size));
          y += small.line;
        }
      }
    } else if (b.kind === 'gap') y += gap;
    else if (b.kind === 'notes') {
      if (y > PAD.top) {
        y += PAD.bottom;
        rules.push(y);
        y += 1 + NOTE.top;
      }
      const indent = widthOf(NOTE.bullet, note.size);
      for (const item of b.items)
        wrap(item.split(' '), room - indent, note.size).forEach((text, i) => {
          notesAt.push({ text, first: i === 0, top: y });
          inner = Math.max(inner, indent + widthOf(text, note.size));
          y += note.line;
        });
      y += NOTE.bottom;
    } else {
      const table = tables.find((x) => x.block === b)!;
      y += TABLE.top;
      tablesAt.push({ table, top: y });
      y += table.rows.length * LINE + TABLE.bottom;
    }
  }
  y += PAD.bottom;
  if (hint) {
    rules.push(y);
    placed.push({ text: hint, tone: 'hint', top: y + 1 + FOOTER.top, size: HINT_SIZE });
    inner = Math.max(inner, widthOf(hint, HINT_SIZE));
    y += 1 + FOOTER.top + LINE + FOOTER.bottom;
  }

  /** 한 줄 → 폭에 맞춰 나눈 줄들. " · " 로 이은 정보는 되도록 그 자리에서 나누고, 조각마다 색이 다르면 나눈 글자에 원래 색을 다시 붙인다 */
  function colored({ text, tone, spans }: CardLine, max: number): { text: string; colors?: string[] }[] {
    // 수치와 내 기준("80~98 (98↑)")은 떨어지지 않게
    const glued = text.replace(/(?<=\d) (?=\(\d)/g, '\u00a0');
    const parts = widthOf(glued) > max ? glued.split(' · ') : [glued];
    const rows = parts.reduce<string[]>((out, part) => {
      const last = out.at(-1);
      if (last !== undefined && widthOf(`${last} · ${part}`) <= max) return [...out.slice(0, -1), `${last} · ${part}`];
      return [...out, ...wrap(part.split(' '), max)];
    }, []).map((x) => x.replaceAll('\u00a0', ' '));
    if (!spans) return rows.map((x) => ({ text: x }));
    const chars = spans.flatMap((s) => [...s.text].map((char) => ({ char, color: COLOR[s.tone] })));
    let at = 0;
    return rows.map((x) => ({
      text: x,
      colors: [...x].map((c) => {
        // 줄을 나누며 빠진 공백·가운뎃점은 건너뛴다
        while (chars[at]!.char !== c) at++;
        return chars[at++]!.color;
      }),
    }));
  }

  /** 이어 쓰는 목록: 항목 중간에서 줄을 나누지 않는다 */
  function flowLines(items: CardLine[], max: number, sep: string, size = SIZE): { text: string; colors: string[] }[] {
    const out: { text: string; colors: string[] }[] = [];
    const paint = (text: string, tone: CardTone) => [...text].map(() => COLOR[tone]);
    for (const { text, tone, spans = [{ text, tone }] } of items) {
      const colors = spans.flatMap((s) => paint(s.text, s.tone));
      const last = out.at(-1);
      const add = (more: string, moreColors: string[]) => {
        last!.text += more;
        last!.colors.push(...moreColors);
      };
      if (last && widthOf(`${last.text}${sep}${text}`, size) <= max) add(sep + text, [...paint(sep, tone), ...colors]);
      else {
        // 줄이 바뀌어도 이어지는 것이 보이게 쉼표·"+" 를 남긴다
        if (last) add(sep.trimEnd(), paint(sep.trimEnd(), tone));
        out.push({ text, colors });
      }
    }
    return out;
  }

  const box = inner + 2 * PAD.x + 2;
  const canvas = Math.max(width, box);
  const left = (canvas - box) / 2;
  for (const c of choices) {
    const [x, w, titleWidth] = [left + 1 + PAD.x - CHOICE.out, inner + 2 * CHOICE.out, widthOf(c.title, note.size)];
    body.push(
      `<rect x='${round(x) + 0.5}' y='${c.top + 0.5}' width='${round(w) - 1}' height='${c.bottom - c.top}' rx='4' fill='none' stroke='${CHOICE_BORDER}'/>`,
      `<rect x='${round((canvas - titleWidth) / 2 - 7)}' y='${c.top - 2}' width='${round(titleWidth + 14)}' height='5' fill='${BOX}'/>`,
      draw(c.title, (canvas - titleWidth) / 2, c.top - CHOICE.title / 2, COLOR.text, note.size, CHOICE.title),
    );
  }
  for (const i of images) body.push(`<image x='${round(canvas / 2 + i.left)}' y='${i.top}' width='${i.width}' height='${i.height}'${i.opacity ? ` opacity='${i.opacity}'` : ''} href='${i.href}'/>`);
  for (const p of placed) body.push(draw(p.text, p.left === undefined ? (canvas - widthOf(p.text, p.size)) / 2 : canvas / 2 + p.left, p.top, p.colors ?? COLOR[p.tone], p.size, p.line));
  for (const { table, top } of tablesAt) {
    const x0 = (canvas - table.width) / 2;
    table.rows.forEach((r, i) => r.forEach((c, j) => c.text && body.push(draw(c.text, x0 + table.starts[j]!, top + i * LINE, COLOR[c.tone]))));
  }
  for (const n of notesAt) {
    const x = left + 1 + PAD.x;
    if (n.first) body.push(draw(NOTE.bullet, x, n.top, COLOR.hint, note.size, note.line));
    body.push(draw(n.text, x + widthOf(NOTE.bullet, note.size), n.top, COLOR.hint, note.size, note.line));
  }
  const height = y + 1;
  const scale = width / canvas;
  const defs = [...used].map((c) => `<path id='${idOf(c)}' d='${outline(c)}'/>`);
  const svg = [
    `<svg xmlns='http://www.w3.org/2000/svg' width='${width}' height='${round(height * scale)}' viewBox='0 0 ${round(canvas)} ${round(height)}'>`,
    `<defs>${defs.join('')}</defs>`,
    `<rect x='${round(left) + 0.5}' y='0.5' width='${round(box) - 1}' height='${round(height) - 1}' fill='${BOX}' stroke='${BORDER}'/>`,
    ...rules.map((at) => `<path d='M${round(left)},${round(at) + 0.5}h${round(box)}' stroke='${BORDER}'/>`),
    ...body,
    '</svg>',
  ].join('');
  return { svg, width, height: round(height * scale) };
}

/** 마크다운 이미지 주소로 쓸 수 있게: 공백·괄호·꺾쇠 등만 바꿔서 base64 보다 작다 */
export const svgDataUri = (svg: string) => `data:image/svg+xml,${svg.replace(/[%#<>"()&\\\s]|[^\x20-\x7e]/gu, (c) => (c === '(' ? '%28' : c === ')' ? '%29' : encodeURIComponent(c)))}`;
