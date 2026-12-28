/**
 * 용어 변환 데이터 (terms.json) — 거래 은어·줄임말 ↔ 정식 명칭.
 * - display: 화면에 보일 짧은 이름 (스탯 → "파레", "스탯/스킬id" → "앰플")
 * - combos: 같은 접사의 묶음 은어 (올레·쌍패·풀스옵). values = 수치를 이 기호로 이어 함께 쓴다 ("맥어레 (3/20)", "라뎀 (2-99)")
 * - choices: 수치가 같은 옵션이 모두 있을 때(하나면 되는 후보·선호) 하나로 쓰는 이름 ("단일레지 30")
 * - types / bases: 아이템 검색 별칭 (종류 코드 / 베이스 코드 → 은어)
 * - uniques / sets: 세트·유니크 아이템 / 세트 이름 검색 별칭 (영문 키 → 은어)
 * - sunders: 파괴참 검색 별칭 (조합 재료인 잠복하는 파괴참의 영문 키 → 은어). "파괴참" 하나로는 6종 전체
 * - runewords: 룬워드 검색 별칭 (영문 이름 → 은어). 단어 첫 글자 줄임말(명굴·정손)은 자동
 * - stats: 옵션 검색 용어집 (은어 → 스탯). types 가 있으면 그 종류와 함께 썼을 때만 ("스킬참")
 *   match·quality·sockets = 옵션을 모두 요구하는 것이 아닌 은어 (glossary.ts)
 * - uses: 규칙 용도(use) 검색 별칭 (용도 → 은어). 화면에는 용도만 보이고 검색만 된다 ("신뢰마" → 용도가 신뢰인 규칙)
 * - builds: 빌드 이름 ("질딘")과 룬 작업 이름 ("렘작"). 규칙의 용도(use)는 원래 검색되고, 여기 적힌 이름은 참고(note)에 적힌 규칙도 찾는다
 */
import type { GlossaryTerm } from './glossary';
import data from './terms.json';

export interface TermsData {
  display: Record<string, string>;
  combos: { stats: string[]; label: string; sameValue?: boolean; values?: string }[];
  choices: { stats: string[]; label: string }[];
  types: Record<string, string[]>;
  bases: Record<string, string[]>;
  runewords: Record<string, string[]>;
  uniques: Record<string, string[]>;
  sets: Record<string, string[]>;
  sunders: Record<string, string[]>;
  stats: GlossaryTerm[];
  uses: Record<string, string[]>;
  builds: string[];
}

export const TERMS: TermsData = data as TermsData;
