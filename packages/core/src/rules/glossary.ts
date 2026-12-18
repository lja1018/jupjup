/**
 * 거래 은어 → 옵션. 사용자가 쓰는 표현을 그대로 모아 두고, 규칙 편집기 옵션 검색에 쓴다.
 * 데이터는 terms.json 의 stats — 새 용어는 거기에 추가 (출처: 사용자, 날짜).
 */
import { TERMS } from './terms';

export interface GlossaryTerm {
  term: string;
  meaning?: string;
  /** 이 용어가 가리키는 스탯 (param 포함 가능) */
  stats: { stat: string; param?: number }[];
  /** 이 종류(하위 포함)와 함께 썼을 때만 이 뜻 ("스킬참" 의 스킬 = 기술 트리 아무거나. "스킬" 만 쓰면 직업 기술 전체) */
  types?: string[];
}

export const GLOSSARY: GlossaryTerm[] = TERMS.stats;

export function glossaryMatches(query: string): GlossaryTerm[] {
  const q = query.trim();
  if (!q) return [];
  return GLOSSARY.filter((g) => g.term === q || g.term.startsWith(q));
}
