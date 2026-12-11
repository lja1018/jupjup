import type { RuleTarget } from './rule';

/**
 * 종류·등급 단위 공통 설명 (packages/rules/notes.json).
 * 예: 매직 장갑 — "자벨마가 사용하니 요구 힘이 너무 높으면 값어치가 떨어짐"
 */
export interface TypeNote {
  id: string;
  target: RuleTarget;
  note: string;
  source?: string;
}

/**
 * 이 아이템(타입 체인·등급)에 해당하는 설명.
 * 등급을 안 정한 종류 설명(베이스 고르는 법 등)은 일반 베이스용 — 옵션이 고정된 세트·유니크에는 안 붙인다.
 */
export function notesFor(notes: TypeNote[], types: string[], quality?: string): TypeNote[] {
  const fixed = quality === 'set' || quality === 'unique';
  return notes.filter(
    (n) =>
      (n.target.qualities ? !quality || n.target.qualities.includes(quality as never) : !fixed) &&
      (!n.target.types || n.target.types.some((t) => types.includes(t))) &&
      !n.target.excludeTypes?.some((t) => types.includes(t)),
  );
}
