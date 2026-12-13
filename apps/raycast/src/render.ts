import type { NotValuableEntry, Rule, TypeNote } from '@jupjup/core';
import { GAMBLE_TEXT, type GambleItem, type GambleScreen, type ResultGroup, type ResultItem, type Row, type Section } from '@jupjup/ui-core';

/**
 * 화면 구성(@jupjup/ui-core 레이아웃) → Raycast 상세 패널 마크다운.
 * 태그 줄(필수·추가 옵션, 룬, 소켓·종류)과 라벨(룬워드 이름, 추가 패치)은 메타데이터라 appraise.tsx 가 그린다.
 */

export interface Loaded {
  rules: Rule[];
  notes: TypeNote[];
  notValuable: NotValuableEntry[];
}

/** 마크다운에 들어가는 섹션 (나머지는 메타데이터) */
const MARKDOWN_ROLES = new Set<Section['role']>(['use', 'matches', 'notes', 'defense', 'set', 'fixed', 'options', 'bases']);
/** 한 줄로 이어 쓰는 섹션: "**용도** a / b" */
const INLINE: Partial<Record<Section['role'], string>> = { use: ' / ', matches: ', ', set: ', ' };

export const isMarkdownSection = (s: Section) => MARKDOWN_ROLES.has(s.role);

/** 마크다운에서 "~" 두 개가 취소선이 되지 않게 (범위 표기 182~225 등). 코드 조각 안은 이스케이프가 글자로 보여서 그대로 */
const md = (s: string) =>
  s
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 ? part : part.replace(/~/g, '\\~')))
    .join('');

/**
 * 문구 조각: 변동 수치(variable)는 진하게 + 인라인 코드.
 * 마크다운은 글자 색을 지정할 수 없어서, Raycast 가 코드 조각을 다른 색·배경으로 그리는 것으로 색 변화를 낸다
 */
const spanText = (r: Row) => (r.spans ? r.spans.map((x) => (x.tone === 'variable' ? `**\`${x.text}\`**` : x.text)).join('') : r.text);

function rowLines(r: Row): string[] {
  const head =
    r.value !== undefined ? `**${r.text}** — ${r.value}${r.aside ? ` (${r.aside})` : ''}` : r.children?.length ? `**${r.text}**` : spanText(r);
  return [`- ${r.tone === 'pinned' ? '📌 ' : ''}${head}`, ...(r.children ?? []).map((c) => `  - ${c.text}`)];
}

function sectionBlock(s: Section): string {
  const title = `**${s.title ?? ''}**`;
  const sep = INLINE[s.role];
  if (sep !== undefined) return `${title} ${s.rows.map((r) => r.text).join(sep)}`;
  const head = s.note ? `${title} (${s.note})` : title;
  // 표: 기준을 넘는 줄은 진하게 (muted = 기준 미달)
  if (s.look === 'table') {
    const cell = (r: Row, v: string) => (r.tone === 'muted' ? v : `**${v}**`);
    return [head, '', '| | |', '|:--|--:|', ...s.rows.map((r) => `| ${cell(r, r.text)} | ${cell(r, r.value ?? '')} |`)].join('\n');
  }
  const rows = s.rows.length ? s.rows.flatMap(rowLines) : s.empty ? [`- ${s.empty}`] : [];
  return [head, ...rows].join('\n');
}

const blocks = (parts: (string | undefined)[]) => md(parts.filter(Boolean).join('\n\n'));

/** 결과 한 줄의 상세: 항목 섹션 → 그룹 공통 섹션(세트·고정 옵션) */
export function itemMarkdown(group: ResultGroup, item: ResultItem): string {
  return blocks([...item.detail, ...group.sections].filter(isMarkdownSection).map(sectionBlock));
}

/** 성립하는 규칙이 없는 그룹: 이유 → 세트·고정 옵션 → 참고 */
export function emptyMarkdown(group: ResultGroup): string {
  return blocks([group.empty?.description, ...[...group.sections, ...(group.empty?.sections ?? [])].filter(isMarkdownSection).map(sectionBlock)]);
}

/** 도박 상세: 아이템 설명 → 등급 확률. 메타데이터에는 취소선이 없어서 전부 마크다운으로 (macOS·Windows 공통) */
export function gambleMarkdown(screen: GambleScreen, item: GambleItem): string {
  const line = (r: Row) => `${md(r.text)}: ${r.struck ? `~~${md(r.value ?? '')}~~` : `**${md(r.value ?? '')}**`}${r.aside ? ` ${md(r.aside)}` : ''}`;
  const info = item.info.flatMap((r) => [`- ${line(r)}`, ...(r.children ?? []).map((c) => `  - ${line(c)}`)]).join('\n');
  const odds = [`**${GAMBLE_TEXT.quality}**`, '', '| | | |', '|:--|--:|:--|', ...screen.quality.map((r) => `| ${r.text} | **${r.value}** | ${r.aside ?? ''} |`)].join('\n');
  return [info, odds].filter(Boolean).join('\n\n---\n\n');
}
