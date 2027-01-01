import { expandRules, originId, type DisplayMode, type ItemImage, type Rule } from '@jupjup/core';
import type { ConditionLine } from './condition-line';
import type { Card, CardLine, CardSlot, CardTone } from './layout';
import { cellText, groupLine, joinChoices, SPACED } from './slot-table';

/**
 * 레어 주얼: 용도 하나 = 카드 한 장, 왼쪽 = 규칙의 필수, 오른쪽 = 함께 붙으면 되는 조합 (한 줄에 하나, 사용자 2026-12-31).
 * 조합을 "올레 10 · 패힛 7 · …" 로 늘어놓으면 같은 옵션이 줄마다 되풀이돼 읽기 어렵다.
 * 규칙의 메모는 짧은 쓰임새("물리/PK용")라 아래에 따로 두지 않고 이름 옆에 이어 쓴다
 */
export const COMBO_TYPES = new Set(['jewl']);

/** 왼쪽 필수 하나와 오른쪽 조합들 */
export interface ComboRow {
  head: ConditionLine[];
  options: ConditionLine[][];
}
export interface ComboUse {
  use: string;
  note?: string;
  rows: ComboRow[];
}

const RES = ['fireresist', 'lightresist', 'coldresist', 'poisonresist'];
const isSingleRes = (c: ConditionLine) => c.conditions?.length === 1 && !c.conditions[0]!.sumStats && RES.includes(c.conditions[0]!.stat);
const textOf = (cs: ConditionLine[]) => cs.map((c) => c.text).join(' + ');

/** 단일 저항만 다른 조합 넷을 "단일레지 30" 한 줄로 (joinChoices 와 같은 기준) */
function joinRes(options: ConditionLine[][], mode: DisplayMode): ConditionLine[][] {
  const restOf = (o: ConditionLine[]) => (o.filter(isSingleRes).length === 1 ? textOf(o.map((c) => (isSingleRes(c) ? { ...c, text: '' } : c))) : undefined);
  const done = new Set<string>();
  return options.flatMap((o) => {
    const rest = restOf(o);
    if (rest === undefined) return [o];
    if (done.has(rest)) return [];
    done.add(rest);
    const same = options.filter((x) => restOf(x) === rest);
    return joinChoices(same.map((x) => [x.find(isSingleRes)!]), mode).map(([res]) => o.map((c) => (isSingleRes(c) ? res! : c)));
  });
}

/**
 * 감정된 조합(펼친 규칙과 조건 줄) → 용도마다의 표. 원래 규칙의 필수가 왼쪽, 고른 추가 옵션이 오른쪽이고 순서도 규칙에 적힌 그대로.
 * 모든 규칙이 '용도 + 필수 + 다음 중 하나' 이고 용도마다 메모가 하나일 때만 — 아니면 빠지는 내용이 생겨 보통 카드로 (undefined)
 */
export function comboUses(hits: { rule: Rule; lines: ConditionLine[] }[], rules: Rule[], mode: DisplayMode): ComboUse[] | undefined {
  const linesOf = new Map(hits.map((h) => [h.rule.id, h.lines]));
  const byOrigin = new Map<string, Rule[]>();
  for (const r of expandRules(rules)) byOrigin.set(originId(r.id), [...(byOrigin.get(originId(r.id)) ?? []), r]);
  const out: ComboUse[] = [];
  for (const [origin, all] of byOrigin) {
    const own = all.filter((r) => linesOf.has(r.id));
    if (!own.length) continue;
    const { use, note } = all[0]!;
    if (!use || all.some((r) => r.id === origin || r.use !== use || r.note !== note || r.sockets || r.defense || r.target.items || r.target.ethereal)) return undefined;
    // 펼칠 때 원래 규칙의 필수는 같은 조건 객체로 모든 조합에 들어간다 (추가 옵션에 따로 적은 '힘 9' 는 다른 객체라 오른쪽에 남는다)
    const head = new Set(all[0]!.wanted.filter((c) => all.every((r) => r.wanted.includes(c))));
    const isHead = (c: ConditionLine) => !!c.conditions?.every((x) => head.has(x));
    const lines = own.map((r) => linesOf.get(r.id)!);
    const row: ComboRow = { head: lines[0]!.filter(isHead), options: joinRes(lines.map((l) => l.filter((c) => !isHead(c))), mode) };
    if (!row.head.length || row.options.some((o) => !o.length)) return undefined;
    const same = out.find((x) => x.use === use);
    if (!same) out.push({ use, ...(note ? { note } : {}), rows: [row] });
    else if (same.note !== note) return undefined;
    else same.rows.push(row);
  }
  return out.length ? out : undefined;
}

const headLine = (cs: ConditionLine[], mode: DisplayMode): CardLine => ({ ...groupLine(cs, 'text', mode), text: cs.map((c) => cellText(c, mode)).join(SPACED) });

export function comboCard({ use, note, rows }: ComboUse, images: ItemImage[] | undefined, tone: CardTone, copy: string, notes: string[], mode: DisplayMode): Card {
  const name: CardLine = { text: note ? `${use} ${note}` : use, tone, copy, ...(note ? { spans: [{ text: use, tone }, { text: ` ${note}`, tone: 'text' as const }] } : {}) };
  const slots = rows.map(({ head, options }): CardSlot => ({
    label: '',
    heads: [headLine(head, mode)],
    required: options.map((o) => ({ cells: o.map((c) => groupLine([c], 'required', mode)) })),
    preferred: [],
  }));
  return { blocks: [...(images?.length ? [{ kind: 'image' as const, images }] : []), { kind: 'line', line: name }, { kind: 'slots', untitled: true, rows: slots }, ...(notes.length ? [{ kind: 'notes' as const, items: notes }] : [])] };
}

/** 전체 비교: 용도 | 왼쪽 | 오른쪽. 되풀이되는 용도와 왼쪽은 처음 한 번만 */
export function comboCompare(uses: ComboUse[], title: string, tone: CardTone, mode: DisplayMode): Card {
  const blank: CardLine = { text: '', tone: 'text' };
  const rows = uses.flatMap((u) =>
    u.rows.flatMap((r, i) =>
      r.options.map((o, j): CardLine[] => [i || j ? blank : { text: u.use, tone: 'text' }, j ? blank : headLine(r.head, mode), { ...groupLine(o, 'required', mode), text: o.map((c) => cellText(c, mode)).join(SPACED) }]),
    ),
  );
  return { blocks: [{ kind: 'line', line: { text: title, tone } }, { kind: 'table', rows }] };
}
