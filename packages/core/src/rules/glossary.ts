/**
 * 거래 은어 → 옵션. 사용자가 쓰는 표현을 그대로 모아 두고, 규칙 편집기 옵션 검색에 쓴다.
 * 데이터는 terms.json 의 stats — 새 용어는 거기에 추가 (출처: 사용자, 날짜).
 */
import type { Quality } from '../model/item';
import { TERMS } from './terms';

export interface GlossaryTerm {
  term: string;
  meaning?: string;
  /** 이 용어가 가리키는 스탯 (param 포함 가능). min = 규칙이 이 수치 이상을 요구할 때만 (크루얼 퀴크니스의 증뎀 300) */
  stats: { stat: string; param?: number; min?: number }[];
  /** 이 종류(하위 포함)와 함께 썼을 때만 이 뜻 ("스킬참" 의 스킬 = 기술 트리 아무거나. "스킬" 만 쓰면 직업 기술 전체) */
  types?: string[];
  /** 규칙과 맞추는 법. 없으면 옵션을 모두 요구하는 규칙, any = 하나라도 요구하는 규칙 (단일저항·노바), sum = 이 옵션들의 합계 조건이 있는 규칙 (레지합) */
  match?: 'any' | 'sum';
  /** 이 등급의 규칙만 */
  quality?: Quality;
  /** 옵션 대신 소켓 수를 요구하는 규칙 (주얼러 = 4솟 이상). byType = 이 종류(하위 포함)만 다른 수 (써클릿류 3) */
  sockets?: { min: number; byType?: Record<string, number> };
}

export const GLOSSARY: GlossaryTerm[] = TERMS.stats;

export function glossaryMatches(query: string): GlossaryTerm[] {
  const q = query.trim();
  if (!q) return [];
  return GLOSSARY.filter((g) => g.term === q || g.term.startsWith(q));
}
