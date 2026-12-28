import type { Card, SlotLine } from './layout';

/** 필수·선호 표를 글자로: ["접두 1개", "독과 뼈 3 [맹독]", "강령술사 2 [강령술사의]"], 선호는 "- " 뒤에. 옵션 사이는 빈칸 셋 */
const lineText = (l: SlotLine) => [...(l.color ? [`${l.color}:`] : []), ...l.cells.map((c) => `${c.text}${c.affix ? ` [${c.affix}]` : ''}`)].join('   ');
export const slotTexts = (c: Card): string[][] =>
  c.blocks.flatMap((b) => (b.kind === 'slots' ? b.rows.map((r) => [[r.label, r.count].filter(Boolean).join(' '), ...r.required.map(lineText), ...r.preferred.map((l) => `- ${lineText(l)}`)]) : []));
/** '다른 용도'·'조합별 선호': [이름, 필요한 옵션, "선호 추가: …"] */
export const useTexts = (c: Card): string[][] =>
  c.blocks.flatMap((b) => (b.kind === 'uses' ? b.items.map((u) => [u.name, ...(u.required ? [u.required.text] : []), ...(u.preferred ? [`${u.preferred.label}: ${u.preferred.cells.map((x) => x.text).join('   ')}`] : [])]) : []));
/** 비교표의 줄들. 칸 안의 옵션 사이는 빈칸 셋으로 */
export const compareRows = (c: Card): string[][] => c.blocks.flatMap((b) => (b.kind === 'table' ? b.rows.map((r) => r.map((x) => x.text.replaceAll('\u00a0', ' '))) : []));
/** 표의 한 줄 (없으면 undefined) */
export const slotRow = (c: Card, label: string) => slotTexts(c).find((r) => r[0] === label)?.slice(1);
