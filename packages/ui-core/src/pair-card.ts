import type { DisplayMode, ItemImage } from '@jupjup/core';
import type { ConditionLine } from './condition-line';
import type { CardSource } from './item-card';
import type { Card, CardLine, CardSlot } from './layout';
import { cellText, groupLine, joinChoices } from './slot-table';

/**
 * 부적·매직 주얼·매직 반지: 아이템 하나 = 카드 한 장 (사용자 2026-12-28 — 접미마다 카드가 따로면 찾던 옵션을 찾기 힘들다).
 * 왼쪽 = 접미, 오른쪽 = 함께 붙으면 되는 접두 (이 중 하나). 오른쪽이 같은 접미는 한 칸에 모으고, 짝이 없는 것은 맨 아래 '단독' 에.
 */
export const ALONE = '단독';

/** 등급이 여럿이어도 매직은 두 옵션의 짝이 전부라 부적처럼 보여 주는 종류 */
export const PAIR_TYPES = new Set(['jewl', 'ring']);

/** 오른쪽 옵션의 순서 — 모든 줄에서 같게 */
const RES = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
const ORDER = [...RES, 'maxmana', 'tohit', 'armorclass', 'maxdamage', 'mindamage', 'item_addskill_tab', 'lightmaxdam', 'firemaxdam', 'coldmaxdam', 'poisonmaxdam'];
function rankOf(c: ConditionLine): number {
  const stats = (c.conditions ?? []).map((x) => x.stat);
  if (stats.includes('item_maxdamage_percent')) return -1;
  // 증뎀(주얼) → 단일 저항 넷 → 올레 → 나머지. 맥어레는 어레가 아니라 맥뎀 자리
  if (stats.some((s) => RES.includes(s))) return stats.length > 1 ? 1 : 0;
  const at = Math.max(...stats.map((s) => ORDER.indexOf(s)));
  return at < 0 ? ORDER.length : at;
}

const only = (c: ConditionLine, slot: 'prefix' | 'suffix') => c.slots?.length === 1 && c.slots[0] === slot;

export interface PairRow {
  heads: ConditionLine[];
  /** 하나씩 (단독 줄은 함께 있어야 하는 옵션끼리 한 묶음) */
  options: ConditionLine[][];
  alone?: true;
}

/** 짝만으로 다 보여 줄 수 있는 규칙들인지. 용도·선호가 있으면 이 카드에서 사라지므로 보통 카드로 (메모는 카드 아래에) */
export const pairsOnly = (sources: CardSource[]) => sources.every(({ use, item, extras, rooted, nested }) => !use && !item && !nested?.length && !(rooted && extras.length));

/** 규칙마다의 조건 줄 → 짝의 줄들. 규칙 묶음이 아니라 규칙 하나씩에서 만든다 — 묶음은 공통 조건을 떼어 내 "맥어레" 가 풀어진다 */
export function pairRows(rules: ConditionLine[][], mode: DisplayMode): PairRow[] {
  const byHead = new Map<string, PairRow>();
  const alone = new Map<string, ConditionLine[]>();
  for (const lines of rules) {
    const [suffix, prefix] = [lines.find((c) => only(c, 'suffix')), lines.find((c) => only(c, 'prefix'))];
    if (lines.length === 2 && suffix && prefix) {
      const row = byHead.get(suffix.text) ?? byHead.set(suffix.text, { heads: [suffix], options: [] }).get(suffix.text)!;
      if (!row.options.some(([c]) => c!.text === prefix.text)) row.options.push([prefix]);
    } else alone.set(lines.map((c) => c.text).join(' + '), lines);
  }
  const rows: PairRow[] = [];
  for (const { heads, options } of byHead.values()) {
    const sorted = joinChoices(options.map((x, i) => ({ x, i })).sort((a, b) => rankOf(a.x[0]!) - rankOf(b.x[0]!) || a.i - b.i).map(({ x }) => x), mode);
    const key = (os: ConditionLine[][]) => JSON.stringify(os.map(([c]) => [c!.text, c!.popular]));
    const same = rows.find((r) => key(r.options) === key(sorted));
    if (same) same.heads.push(...heads);
    else rows.push({ heads, options: sorted });
  }
  return [...rows, ...(alone.size ? [{ heads: [], options: [...alone.values()], alone: true as const }] : [])];
}

export function pairCard(rows: PairRow[], images: ItemImage[] | undefined, name: CardLine, notes: string[], mode: DisplayMode): Card {
  const slots = rows.map(({ heads, options }): CardSlot => ({
    label: heads.length ? '' : ALONE,
    ...(heads.length ? { heads: heads.map((c): CardLine => ({ ...groupLine([c], 'text', mode), text: cellText(c, mode) })) } : {}),
    required: [{ cells: options.map((g) => groupLine(g, 'required', mode)) }],
    preferred: [],
  }));
  return { blocks: [images?.length ? { kind: 'image', images, beside: [name] } : { kind: 'line', line: name }, { kind: 'slots', untitled: true, rows: slots }, ...(notes.length ? [{ kind: 'notes' as const, items: notes }] : [])] };
}
