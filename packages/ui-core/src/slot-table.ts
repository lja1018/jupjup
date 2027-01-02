import { SHORT_CHOICES, SHORT_LABELS, type DisplayMode, type ModCondition } from '@jupjup/core';
import { ITEM_COLOR } from './card-style';
import { SLOT_LABEL, SLOT_ORDER, type ConditionLine } from './condition-line';
import { COLOR_LABEL, withoutColorNote } from './labels';
import type { Card, CardBlock, CardLine, CardTone, SlotCell, SlotLine, CardSlot } from './layout';

/**
 * 감정 카드의 필수·선호 표 (사용자 2026-12-28): 열 = 필수 / 선호, 줄 = 옵션이 붙는 자리.
 * 표기 규칙은 이 파일 한 곳에만 둔다:
 * - 옵션 사이는 기호 없이 간격으로만. 필수는 모두, 선호는 하나만 있어도 좋다. '1개' 라고 적힌 줄은 적힌 것 중 하나, '최대 3개' 는 그 자리에 붙는 수 (스태프 모드, 레어·크래프트의 접두·접미)
 * - 함께 있어야 하는 옵션만 " · " 로 잇는다. '1개' 가 아닌 필수 줄에서 하나면 되는 것만 " / ". 접두·접미에서 적힌 것이 3개를 넘어 모두 붙을 수 없으면 " / " 도 없이 (레어 극딮 장갑, 사용자 2027-01-01)
 * - 하나면 되는 묶음이 모두 접두(또는 모두 접미)면 '조합' 줄로 빼지 않고 그 자리 줄에: "풀스옵 · 증뎀 300 / 증뎀 450" (레어 자벨린, 사용자 2027-01-02)
 * - 필수가 '이 계열 2 또는 저 계열 2' 면 계열을 한 줄에 하나씩 (레어 장갑, 사용자 2027-01-01)
 * - 네 저항이 같은 수치로 모두 있으면 "단일레지 30" 하나로 (joinChoices()). 셋만 있거나 수치가 다르면 그대로
 * - 기술은 짧게 ("독과 뼈 3"), 선호 스킬은 수치 없이 이름만
 * - 순위가 있는 선호(규칙의 ranked)는 같은 칸 안에서 순위끼리 묶고 사이를 띄운다. 순위 글자·기호·색은 쓰지 않는다
 */
export const TOGETHER = ' · ';
/** 글자 하나 안에서 옵션 사이를 띄우는 간격 (비교표). 화면에서 한 칸으로 줄지 않게 줄바꿈 없는 빈칸을 섞는다 */
export const SPACED = '\u00a0\u00a0 ';
const EITHER = ' / ';
/** 접사 이름을 옆에 쓰는 줄은 이만큼까지 하나에 한 줄씩, 더 많으면(써클릿·검) 이어서 */
const STACK_MAX = 10;
const ONE = '1개';
const MANY = '최대 3개';

export interface SlotTableOptions {
  mode: DisplayMode;
  /** 아이템 등급: 매직은 접두·접미 1개씩, 레어·크래프트는 3개까지 */
  quality: string;
  /** 옵션을 채우는 접사 이름 (매직만) */
  affixName?: (c: ConditionLine) => string | undefined;
}
export interface SlotSource {
  core: ConditionLine[];
  extras: ConditionLine[][];
  rooted: boolean;
  combos?: ConditionLine[][];
}

const larzuk = (c: ConditionLine) => !!c.sockets && !!c.slots?.includes('larzuk');
const isStaff = (c: ConditionLine) => c.slots?.length === 1 && c.slots[0] === 'staff';

/** 기술 옵션이면 '기술' 을 뺀 짧은 이름 (한글만), 아니면 undefined */
function shortSkill(c: ConditionLine): string | undefined {
  if (c.conditions?.length !== 1) return undefined;
  // 수치를 정하지 않은 기술 부적: "투창과 창 기술" → "투창과 창"
  if (c.conditions[0]!.stat === 'item_addskill_tab' && / 기술$/.test(c.text)) return c.text.replace(/ 기술$/, '');
  // "네크로맨서 기술 2" → "강령술사 2", "독과 뼈 기술 3" → "독과 뼈 3" (직업 이름은 게임 문구로)
  if (c.conditions[0]!.param === undefined || !/ 기술 \d/.test(c.text)) return undefined;
  return c.game[0]?.replace(/ \([^()]* 전용\)$/, '').replace(/ 기술 (?=\d)/, ' ');
}

/** 검색 목록에 쓰는 옵션 글자: 기술만 카드처럼 짧게 (사용자 2026-12-28), 나머지는 그대로 */
export function listText(c: ConditionLine, mode: DisplayMode): string {
  if (mode === 'en') return c.text;
  return c.alts ? c.alts.map((x) => listText(x, mode)).join(' 또는 ') : (shortSkill(c) ?? c.text);
}

/** 표에 쓰는 옵션 글자. nameOnly = 스태프 모드 스킬을 이름만 (선호). 영어는 공식 문구 */
export function cellText(c: ConditionLine, mode: DisplayMode, nameOnly = false): string {
  if (c.alts) return c.alts.map((x) => cellText(x, mode, nameOnly)).join(EITHER);
  return shortText(c, mode, nameOnly).replaceAll(' 또는 ', EITHER);
}
function shortText(c: ConditionLine, mode: DisplayMode, nameOnly: boolean): string {
  const mark = larzuk(c) ? '(L)' : '';
  // 직업 아이템·기술인 것은 알고 있으니 "(Necromancer Only)" 도 뺀다
  if (mode === 'en') return `${c.text.replace(/ \([^()]* Only\)/g, '')}${mark}`;
  const skill = shortSkill(c);
  if (skill) return skill;
  if (isStaff(c) && c.conditions?.every((x) => x.param !== undefined)) {
    // 스태프 모드는 3 이 끝이라 "3↑" 은 "3"
    return nameOnly ? c.text.replace(/ (\(\d+\)|\d+↑?( \(\d+\))?)$/, '') : c.text.replace(/ 3↑$/, ' 3');
  }
  return `${c.text}${mark}`;
}

const fullOf = (c: ConditionLine) => (larzuk(c) ? `라르주크: ${c.full}` : c.full);
/** 옵션 하나, 또는 함께 있어야 하는 옵션들 → 글자 하나 */
export function groupLine(group: ConditionLine[], tone: CardTone, mode: DisplayMode, nameOnly = false): CardLine {
  const text = group.map((c) => cellText(c, mode, nameOnly)).join(TOGETHER);
  return { text: `${group.some((c) => c.popular) ? '★ ' : ''}${text}`, tone, copy: group.map((c) => c.name).join(' + '), full: group.map(fullOf).join(' + ') };
}

/**
 * 하나면 되는 옵션들(후보·선호) 중 이름이 있는 묶음이 같은 수치로 모두 있으면 첫 자리에 하나로: 파레·라레·콜레·포레 30 → "단일레지 30" (사용자 2026-12-28, 모든 아이템 공통).
 * 표시할 때만 합친다 — 메모·포함 관계는 옵션 하나씩 비교한다. 영어는 공식 문구가 없어 그대로
 */
export function joinChoices(groups: ConditionLine[][], mode: DisplayMode): ConditionLine[][] {
  if (mode === 'en') return groups;
  return SHORT_CHOICES.reduce((out, { stats, label }) => {
    /** 옵션 이름을 뺀 나머지 (수치·★·색·자리) — 모두 같아야 합친다 */
    const rest = (g: ConditionLine[]) => {
      const c = g[0]!;
      const stat = c.conditions?.length === 1 && !c.conditions[0]!.sumStats && !c.alts ? c.conditions[0]!.stat : undefined;
      const short = stat && stats.includes(stat) ? SHORT_LABELS[stat] : undefined;
      return g.length === 1 && short && c.text.startsWith(short) ? { stat, value: c.text.slice(short.length), key: JSON.stringify([c.text.slice(short.length), c.popular, c.itemColor, c.slots, c.rank]) } : undefined;
    };
    const same = new Map<string, ConditionLine[][]>();
    for (const g of out) {
      const x = rest(g);
      if (x) same.set(x.key, [...(same.get(x.key) ?? []), g]);
    }
    for (const gs of same.values()) {
      if (new Set(gs.map((g) => rest(g)!.stat)).size !== stats.length) continue;
      const lines = gs.map((g) => g[0]!);
      const { via: _, element: __, ...first } = lines[0]!;
      const joined: ConditionLine = { ...first, text: `${label}${rest(gs[0]!)!.value}`, full: lines.map((c) => c.full).join(' / '), name: lines.map((c) => c.name).join(' / '), game: lines.flatMap((c) => c.game), conditions: lines.flatMap((c) => c.conditions!) };
      out = out.flatMap((g) => (g === gs[0] ? [[joined]] : gs.includes(g) ? [] : [g]));
    }
    return out;
  }, groups);
}

/** 줄 이름. 여러 자리의 합("라뎀 99" = 접두 + 접미)은 "접두+접미" */
function rowLabel(c: ConditionLine): string {
  if (c.slots?.length) return [...c.slots].sort((a, b) => SLOT_ORDER.indexOf(a) - SLOT_ORDER.indexOf(b)).map((s) => (s === 'larzuk' ? SOCKETS : SLOT_LABEL[s])).join('+');
  return c.sockets ? SOCKETS : OTHER;
}
const SOCKETS = '소켓';
const OTHER = '기타';
const TOGETHER_ROW = '함께';
const COMBO_ROW = '조합';
const ROW_ORDER = [SLOT_LABEL.craft, SLOT_LABEL.prefix, SLOT_LABEL.suffix, SLOT_LABEL.staff, SLOT_LABEL.auto, SLOT_LABEL.superior, SOCKETS, OTHER];
/** "고정+접미" 는 '고정' 바로 뒤, 조합 줄은 맨 뒤 */
const rankOf = (label: string) => {
  const at = ROW_ORDER.indexOf(label.split(/[+·]/)[0]!);
  return at < 0 ? ROW_ORDER.length : at + (ROW_ORDER.includes(label) ? 0 : 0.5);
};

/** 같은 옵션인지 (수치 무관) */
const sameStat = (a: ConditionLine, b: ConditionLine) => {
  const key = (c: ConditionLine) => (c.conditions ? JSON.stringify(c.conditions.map((x) => [x.stat, x.param, x.sumStats])) : `${c.kind ?? ''}${c.sockets ?? ''}`);
  return key(a) === key(b);
};

/**
 * 매직의 접두 + 오토로 최대치가 되는 옵션(투창 6 = 접두 3 + 오토 3)은 접두 줄과 오토 줄로 나눈다 — 합쳐 쓰면 접두 이름이 안 보인다 (사용자 2026-12-28).
 * split = 접사별 몫(familyLines()). 몫의 합이 필수 수치와 다르면(다른 조합으로도 되는 수치) 나누지 않는다
 */
export function splitAutoSums(core: ConditionLine[], split: ConditionLine[] = []): ConditionLine[] {
  return core.flatMap((c) => {
    const [only, ...rest] = c.conditions ?? [];
    if (!only || rest.length || c.slots?.length !== 2 || !c.slots.includes('prefix') || !c.slots.includes('auto')) return [c];
    const parts = split.filter((x) => x.conditions?.length === 1 && sameStat(x, c));
    return parts.length === 2 && parts.reduce((sum, x) => sum + (x.conditions![0]!.min ?? 0), 0) === only.min ? parts : [c];
  });
}

/** 필수·선호 표 */
export function slotTable({ core, extras: each, rooted, combos = [] }: SlotSource, { mode, quality, affixName }: SlotTableOptions): CardSlot[] {
  const extras = joinChoices(each, mode);
  const magic = quality === 'magic';
  const affixCount = magic ? ONE : quality === 'rare' || quality === 'crafted' ? MANY : undefined;
  interface Item { cell: SlotCell; color?: string; rank?: number; line?: true }
  const rows: { label: string; count?: string; required: Item[]; preferred: Item[]; stacked?: true }[] = [];
  /** 그 자리에 몇 개까지 붙는지: 스태프 모드는 등급과 상관없이 3개까지 (안 붙을 수도 있다) */
  const capacityOf = (label: string) => (label === SLOT_LABEL.staff ? MANY : label === SLOT_LABEL.prefix || label === SLOT_LABEL.suffix ? affixCount : undefined);
  const rowAt = (label: string, count = capacityOf(label)) => {
    const found = rows.find((r) => r.label === label && r.count === count);
    return found ?? rows[rows.push({ label, ...(count ? { count } : {}), required: [], preferred: [] }) - 1]!;
  };
  const named = (c: ConditionLine, line: CardLine): SlotCell => {
    const affix = affixName?.(c);
    return affix ? { ...line, affix } : line;
  };
  const one = (c: ConditionLine, tone: CardTone, nameOnly = false) => named(c, groupLine([c], tone, mode, nameOnly));

  const item = (c: ConditionLine): Item => ({ cell: one(c, 'required'), ...(c.itemColor ? { color: c.itemColor } : {}) });

  for (const c of core) {
    const row = rowAt(rowLabel(c));
    // 매직의 접두·접미는 '1개' 줄이라 "A 또는 B" 를 나란히 쓴다
    const skills = row.count !== ONE && !!c.alts?.every((x) => x.conditions?.length === 1 && x.conditions[0]!.stat === 'item_addskill_tab');
    const each = (row.count === ONE || skills) && c.alts ? c.alts : [c];
    row.required.push(...each.map((x) => ({ ...item(x), ...(skills ? { line: true as const } : {}) })));
  }

  if (combos.length) rowAt(COMBO_ROW, ONE).required.push(...combos.map((x) => ({ cell: groupLine(x, 'required', mode) })));

  const popularFirst = [...extras.filter((g) => g.some((c) => c.popular)), ...extras.filter((g) => !g.some((c) => c.popular))];
  if (!rooted && extras.length) {
    // 이 중 하나는 있어야 한다
    const places = [...new Set(extras.flat().map(rowLabel))];
    const grouped = extras.some((g) => g.length > 1);
    if (grouped && places.length === 1 && capacityOf(places[0]!) === MANY) {
      const text = popularFirst.map((g) => groupLine(g, 'required', mode).text).join(EITHER);
      rowAt(places[0]!).required.push({ cell: { ...groupLine(popularFirst.flat(), 'required', mode), text } });
    } else if (grouped) rowAt(COMBO_ROW, ONE).required.push(...popularFirst.map((x) => ({ cell: groupLine(x, 'required', mode) })));
    else {
      const labels = [...new Set(extras.map((g) => rowLabel(g[0]!)))].sort((a, b) => rankOf(a) - rankOf(b));
      const label = labels.join('·');
      const row = rowAt(label, capacityOf(label) ?? ONE);
      // 이미 필수인 옵션이 있거나 셋 이하라 모두 필수로 읽힐 수 있으면 " / " 로. 접두·접미에서 3개를 넘으면 간격으로만
      const over = label !== SLOT_LABEL.staff && row.required.length + extras.length > 3;
      if (row.count === MANY && !over && (row.required.length || extras.length <= 3)) row.required.push({ cell: { ...groupLine(popularFirst.flat(), 'required', mode), text: popularFirst.flat().map((c) => cellText(c, mode)).join(EITHER) } });
      else row.required.push(...popularFirst.map(([c]) => item(c!)));
    }
  } else {
    const singles = each.filter((g) => g.length === 1).map((g) => g[0]!);
    for (const g of extras) {
      if (g.length === 1) {
        rowAt(rowLabel(g[0]!)).preferred.push({ cell: one(g[0]!, 'preferred', true), ...(g[0]!.rank ? { rank: g[0]!.rank } : {}) });
        continue;
      }
      // 하나씩 이미 다 있으면 묶음은 되풀이
      if (g.every((c) => singles.some((s) => sameStat(s, c)))) continue;
      // 에테일 때만 좋은 옵션: "내회 (에테)"
      const rest = g.filter((c) => c.kind !== 'ethereal');
      if (rest.length === 1 && g.length === 2 && rest[0]!.conditions) {
        const [c] = rest as [ConditionLine];
        const line = groupLine(g, 'preferred', mode);
        rowAt(rowLabel(c)).preferred.push({ cell: named(c, { ...line, text: `${cellText(c, mode, true)} (${cellText(g.find((x) => x !== c)!, mode)})` }) });
        continue;
      }
      const labels = new Set(g.map(rowLabel));
      const label = labels.size === 1 ? [...labels][0]! : TOGETHER_ROW;
      rowAt(label).preferred.push({ cell: groupLine(g, 'preferred', mode, true) });
    }
  }

  return rows
    .map((r, i) => ({ r, i }))
    .sort((a, b) => rankOf(a.r.label) - rankOf(b.r.label) || a.i - b.i)
    .map(({ r }) => ({ label: r.label, ...(r.count ? { count: r.count } : {}), required: linesOf(r.required), preferred: linesOf(r.preferred) }));
}

/** 칸 안의 줄 나누기: 색이 바뀌는 옵션은 같은 색끼리, 함께 있어야 하는 묶음·접사 이름이 있는 옵션·line 은 하나에 한 줄, 나머지는 이어서 */
function linesOf(items: { cell: SlotCell; color?: string; rank?: number; line?: true }[]): SlotLine[] {
  if (!items.length) return [];
  const ranks = [...new Set(items.map((x) => x.rank))].sort((a, b) => (a ?? Infinity) - (b ?? Infinity));
  if (ranks.length > 1) return ranks.flatMap((rank, i) => linesOf(items.filter((x) => x.rank === rank)).map((l, j) => (i && !j ? { ...l, apart: true as const } : l)));
  const colors = [...new Set(items.map((x) => x.color))];
  if (colors.some((x) => x)) return colors.map((color) => ({ ...(color ? { color: COLOR_LABEL[color] ?? color, ...(ITEM_COLOR[color] ? { swatch: ITEM_COLOR[color] } : {}) } : {}), cells: items.filter((x) => x.color === color).map((x) => (color ? { ...x.cell, text: withoutColorNote(x.cell.text) } : x.cell)) }));
  const cells = items.map((x) => x.cell);
  const own = new Set(items.filter((x) => x.line).map((x) => x.cell));
  const alone = (c: SlotCell) => own.has(c) || c.text.includes(TOGETHER) || (!!c.affix && cells.length <= STACK_MAX);
  return cells.reduce<SlotLine[]>((out, c) => {
    const last = out.at(-1);
    if (last && !alone(c) && !alone(last.cells[0]!)) last.cells.push(c);
    else out.push({ cells: [c] });
    return out;
  }, []);
}

/** 접사 이름을 숨긴 카드: 이름 때문에 나눈 줄을 한 줄로 잇는다 (Raycast ⌘N) */
export function withoutAffixNames(card: Card): Card {
  if (!hasAffixNames(card)) return card;
  const bare = (lines: SlotLine[]): SlotLine[] =>
    lines.reduce<SlotLine[]>((out, l) => {
      const cells = l.cells.map(({ affix: _, ...c }) => c);
      const last = out.at(-1);
      if (last && !l.apart && !l.color && !last.color && ![...cells, ...last.cells].some((c) => c.text.includes(TOGETHER))) last.cells.push(...cells);
      else out.push({ ...l, cells });
      return out;
    }, []);
  return { blocks: card.blocks.map((b): CardBlock => (b.kind === 'slots' ? { ...b, rows: b.rows.map((r) => ({ ...r, required: bare(r.required), preferred: bare(r.preferred) })) } : b)) };
}
export const hasAffixNames = (card: Card): boolean => card.blocks.some((b) => b.kind === 'slots' && b.rows.some((r) => [...r.required, ...r.preferred].some((l) => l.cells.some((c) => c.affix))));

/** b 의 조건이 a 의 조건을 만족하는지 (같은 옵션이고 수치가 같거나 더 높다) */
function meets(a: ConditionLine, b: ConditionLine): boolean {
  if (b.alts) return b.alts.every((x) => meets(a, x));
  if (a.alts) return a.alts.some((x) => meets(x, b));
  if (!a.conditions || !b.conditions) return !a.conditions && !b.conditions && a.kind === b.kind && a.sockets === b.sockets && (!!a.sockets || a.text === b.text);
  const same = (x: ModCondition, y: ModCondition) =>
    x.stat === y.stat && String(x.param) === String(y.param) && x.max === y.max && x.chance === y.chance && !!x.colored === !!y.colored &&
    JSON.stringify([x.sumStats, x.sumWeights, x.sumMinCount, x.excludeParams]) === JSON.stringify([y.sumStats, y.sumWeights, y.sumMinCount, y.excludeParams]) && (x.min ?? 0) <= (y.min ?? 0);
  return a.conditions.every((x) => b.conditions!.some((y) => same(x, y)));
}
/** a 의 필수가 b 의 필수에 모두 들어 있는지 — b 는 a 카드의 '다른 용도' 가 된다 */
export const contains = (a: ConditionLine[], b: ConditionLine[]) => a.every((x) => b.some((y) => meets(x, y)));
