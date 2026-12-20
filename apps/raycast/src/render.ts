import type { NotValuableEntry, Rule, TypeNote } from '@jupjup/core';
import type { FcrRow, FcrScreen } from '@jupjup/ui-core';

/** 광패 상세 마크다운과 감정에 쓰는 규칙 파일 묶음. 감정 결과의 상세는 카드 이미지다 (card.tsx) */

export interface Loaded {
  rules: Rule[];
  notes: TypeNote[];
  notValuable: NotValuableEntry[];
}

/** 마크다운에서 "~" 두 개가 취소선이 되지 않게 (범위 표기 182~225 등). 코드 조각 안은 이스케이프가 글자로 보여서 그대로 */
const md = (s: string) =>
  s
    .split(/(`[^`]*`)/)
    .map((part, i) => (i % 2 ? part : part.replace(/~/g, '\\~')))
    .join('');

const blocks = (parts: (string | undefined)[]) => md(parts.filter(Boolean).join('\n\n'));

/** 광패: 직업 이름·수치 → 사용자 설명 → 광패가 무엇인지 */
export function fcrMarkdown(screen: FcrScreen, row: FcrRow): string {
  return blocks([`## ${row.title} ${row.value}`, row.fullName, row.note, '---', `**${screen.title}** ${screen.description}`]);
}
