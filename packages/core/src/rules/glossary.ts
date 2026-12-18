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
}

export const GLOSSARY: GlossaryTerm[] = TERMS.stats;

export function glossaryMatches(query: string): GlossaryTerm[] {
  const q = query.trim();
  if (!q) return [];
  return GLOSSARY.filter((g) => g.term === q || g.term.startsWith(q));
}
