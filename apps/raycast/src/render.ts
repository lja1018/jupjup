import type { RunewordView } from '@jupjup/core';
import {
  notesFor,
  QUALITY_COLOR,
  QUALITY_LABEL,
  SLOT_LABEL,
  t,
  type AppraisedRule,
  type HitFamily,
  type ConditionLine,
  type ConditionSlot,
  type DisplayMode,
  type NotValuableEntry,
  type QuickGroup,
  type Rule,
  type TypeNote,
} from '@jupjup/core';
import { baseTier, familyLines, ruleConditions, ruleHow, uniqueOptions } from './data';
import { slotRows, type SlotRow } from '@jupjup/core';
export type { SlotRow };

export interface Loaded {
  rules: Rule[];
  notes: TypeNote[];
  notValuable: NotValuableEntry[];
}

/** 섹션 제목: "모너크 · 매직" */
export function groupTitle(g: QuickGroup, mode: DisplayMode): string {
  return `${t(g.item.label, mode)} · ${t(QUALITY_LABEL[g.quality]!, mode)}`;
}

export interface HeaderTag {
  text: string;
  /** 등급 색 (없으면 기본) */
  color?: { light: string; dark: string };
}

/** 상세 패널 맨 위 뱃지: [모너크] [매직(파랑)] [엘리트] */
export function headerTags(g: QuickGroup, mode: DisplayMode): HeaderTag[] {
  const tier = baseTier(g.item);
  return [
    { text: t(g.item.label, mode) },
    { text: t(QUALITY_LABEL[g.quality]!, mode), color: QUALITY_COLOR[g.quality] },
    ...(tier ? [{ text: tier }] : []),
  ];
}

/** 목록 한 줄: "증뎀 15 + 4소켓" */
export function hitTitle(hit: AppraisedRule, mode: DisplayMode): string {
  return ruleConditions(hit.rule, mode, hit.check).map((c) => c.text).join(' + ');
}

/** 마크다운에서 "~" 두 개가 취소선이 되지 않게 (범위 표기 182~225 등) */
const md = (s: string) => s.replace(/~/g, '\\~');

/** 참고 문장을 항목으로 ("A. B." → ["A", "B"]) */
export function noteLines(note?: string): string[] {
  return (note ?? '').split(/(?<=[.])\s+/).map((x) => x.replace(/\.$/, '').trim()).filter(Boolean);
}

/** 상세 패널 마크다운: 용도 → 참고. 아이템·등급 뱃지(headerTags)와 옵션(hitOptions)은 색 태그 메타데이터 */
export function hitDetail(g: QuickGroup, hit: AppraisedRule, mode: DisplayMode, data: Loaded): string {
  const out: string[] = [];
  if (hit.rule.use) out.push(`**용도** ${hit.rule.use}`);
  if (hit.check.uniques) out.push('', `**해당 아이템** ${ruleHow(hit.check, mode)}`);
  const notes = [...noteLines(hit.rule.note).map((n) => `- ${n}`), ...notesFor(data.notes, g.types, g.quality).map((n) => `- 📌 ${n.note.replace(/\.$/, '')}`)];
  if (notes.length) out.push('', '**참고**', ...notes);
  return md(out.join('\n'));
}

export interface OptionRow {
  text: string;
  /** 접두/접미/오토 … 뱃지 */
  slots: { key: ConditionSlot; label: string }[];
  /** 접사 이름 뱃지 (차폐의, 보석공의 …) */
  affixes: string[];
}

/** 옵션 줄 (접두 → 접미 → … 순) — 상세 패널 메타데이터에 태그로 */
export function hitOptions(hit: AppraisedRule, mode: DisplayMode): OptionRow[] {
  return ruleConditions(hit.rule, mode, hit.check).map((c) => ({
    text: c.text,
    slots: (c.slots ?? []).map((key) => ({ key, label: SLOT_LABEL[key] })),
    affixes: c.via ? c.via.split(' + ') : [],
  }));
}

/** 등급을 지정했는데 쓸모있는 옵션이 없을 때 */
/** 세트·유니크로 찾은 경우: 세트 이름 + 고정 옵션 */
function uniqueBlock(g: QuickGroup, mode: DisplayMode): string[] {
  if (!g.unique) return [];
  const u = g.unique;
  return [
    '',
    ...(u.setName ? [`**세트** ${t(u.setName, mode)}`, ''] : []),
    `**고정 옵션** (요구 레벨 ${u.levelReq})`,
    ...uniqueOptions(u, mode).map((o) => `- ${o}`),
  ];
}

export function emptyDetail(g: QuickGroup, mode: DisplayMode, data: Loaded): string {
  const out = [g.ruleCount ? `규칙 ${g.ruleCount}개 중 성립하는 것 없음.` : g.unique ? '등록된 규칙 없음 (쓸모 판단 기준 없음).' : '이 아이템·등급에 대한 규칙이 없습니다.', ...uniqueBlock(g, mode)];
  const notes = notesFor(data.notes, g.types, g.quality).map((n) => `- 📌 ${n.note.replace(/\.$/, '')}`);
  if (notes.length) out.push('', '**참고**', ...notes);
  return md(out.join('\n'));
}

const toRow = (c: ConditionLine): OptionRow => ({
  text: c.text,
  slots: (c.slots ?? []).map((key) => ({ key, label: SLOT_LABEL[key] })),
  affixes: c.via ? c.via.split(' + ') : [],
});

/** 묶음의 핵심 옵션: 대표 규칙의 옵션, 대표가 없으면 모든 변형에 공통인 옵션 */
export function familyCore(f: HitFamily, mode: DisplayMode): OptionRow[] {
  return familyLines(f, mode).core.map(toRow);
}

const coreText = (f: HitFamily, mode: DisplayMode) => familyCore(f, mode).map((o) => o.text).join(' + ');
const familyUse = (f: HitFamily) => f.root?.rule.use ?? f.variants[0]?.rule.use;

/** 정확한 명칭 (툴팁): 핵심 옵션 */
export function familyTooltip(f: HitFamily, mode: DisplayMode): string {
  return familyLines(f, mode).core.map((c) => c.full).join(' + ');
}

/** 묶음 한 줄 제목: 용도가 있으면 용도, 없으면 핵심 조건 */
export function familyTitle(f: HitFamily, mode: DisplayMode): string {
  return familyUse(f) ?? coreText(f, mode);
}

/** 묶음 부제: 용도가 제목이면 핵심 조건, 대표 없는 묶음이면 "+ 다음 중 하나" */
export function familySubtitle(f: HitFamily, mode: DisplayMode): string | undefined {
  const parts = [familyUse(f) ? coreText(f, mode) : '', f.root ? '' : '+ 다음 중 하나'].filter(Boolean);
  return parts.length ? parts.join(' ') : undefined;
}

/** 변형마다 핵심에 더해지는 옵션 (한 변형 = 한 줄) */
export function familyExtras(f: HitFamily, mode: DisplayMode): OptionRow[] {
  return familyLines(f, mode).extras.map((extra) => {
    const rows = extra.map(toRow);
    return {
      text: rows.map((o) => o.text).join(' + '),
      slots: rows.flatMap((o) => o.slots).filter((s, i, a) => a.findIndex((x) => x.key === s.key) === i),
      affixes: [...new Set(rows.flatMap((o) => o.affixes))],
    };
  });
}

/** 묶음 상세 마크다운: 용도 → 참고 (대표·변형 메모 합침, 중복 제거) */
export function familyDetail(g: QuickGroup, f: HitFamily, mode: DisplayMode, data: Loaded): string {
  const out: string[] = [];
  const all = [...(f.root ? [f.root] : []), ...f.variants];
  const uses = [...new Set(all.map((h) => h.rule.use).filter(Boolean))];
  if (uses.length) out.push(`**용도** ${uses.join(' / ')}`);
  const uniq = [...new Set(all.filter((h) => h.check.uniques).map((h) => ruleHow(h.check, mode)))];
  if (uniq.length) out.push('', `**해당 아이템** ${uniq.join(', ')}`);
  // 일부 조합에만 있는 메모는 조합 이름 아래로 묶음 ("방어 333+" 한 번 + 메모들)
  const lines: string[] = [];
  const byOf = new Map<string, string[]>();
  for (const n of familyLines(f, mode).notes) {
    if (!n.of) lines.push(`- ${n.text}`);
    else (byOf.get(n.of) ?? byOf.set(n.of, []).get(n.of)!).push(n.text);
  }
  for (const [of, texts] of byOf) lines.push(`- **${of.replace(/^★ /, '')}**`, ...texts.map((x) => `  - ${x}`));
  const notes = [...lines, ...notesFor(data.notes, g.types, g.quality).map((n) => `- 📌 ${n.note.replace(/\.$/, '')}`)];
  if (notes.length) out.push('', '**참고**', ...notes);
  out.push(...uniqueBlock(g, mode));
  return md(out.join('\n'));
}

/** 레어·크래프트: 접두·접미 여러 개라 종류 구분 안 함 (매직은 1/1 이라 구분 의미 있음) */
const BY_SLOT_OFF = new Set(['rare', 'crafted']);

/** 묶음 → 핵심 줄들 / 추가 줄들 */
export function familySlotRows(f: HitFamily, mode: DisplayMode, quality: string): { core: SlotRow[]; extras: SlotRow[] } {
  const { core, extras } = familyLines(f, mode);
  const bySlot = !BY_SLOT_OFF.has(quality);
  return { core: slotRows(core.map((c) => [c]), { bySlot }), extras: slotRows(extras, { bySlot }) };
}

/** 룬워드 상세 마크다운: 옵션 → 뼈대 (룬·소켓·종류는 메타데이터 태그) */
export function runewordDetail(v: RunewordView): string {
  const out = ['**옵션**', ...v.options.map((o) => `- ${o}`)];
  out.push('', '**뼈대**');
  if (v.bases.length) {
    for (const b of v.bases) {
      const head = [b.item, b.quality].filter(Boolean).join(' · ');
      out.push(`- **${head}** — ${b.conditions.join(' + ') || '조건 없음'}${b.use && !b.use.includes(v.name) ? ` (${b.use})` : ''}`);
      for (const n of noteLines(b.note)) out.push(`  - ${n}`);
    }
  } else out.push(`- 등록된 뼈대 규칙 없음 — ${v.types.join('·')}${v.excluded.length ? `(${v.excluded.join('·')} 제외)` : ''} ${v.sockets}소켓이면 가능`);
  return md(out.join('\n'));
}
