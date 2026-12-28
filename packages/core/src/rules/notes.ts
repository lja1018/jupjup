import type { RuleTarget } from './rule';

/**
 * 종류·등급 단위 공통 설명 (packages/rules/notes.json).
 * 예: 매직 장갑 — "자벨마가 사용하니 요구 힘이 너무 높으면 값어치가 떨어짐"
 */
export interface TypeNote {
  id: string;
  target: RuleTarget;
  note: string;
  /** 사용자가 "사용하는 것 없음" 으로 확정한 종류·등급 — 규칙이 0개여도 "규칙 미등록" 이 아니다 */
  unused?: true;
  source?: string;
}

/**
 * 이 아이템(타입 체인·등급)에 해당하는 설명.
 * items = 보고 있는 세트·유니크(uniques.json 의 key). 특정 아이템 설명(target.items)은 그 아이템을 볼 때만 붙는다.
 * twoHanded = 보고 있는 베이스가 양손 무기인지. 양손 무기 설명(target.twoHanded)은 양손 베이스를 볼 때만 붙는다 (종류로 볼 때는 안 붙음).
 * 등급을 안 정한 종류 설명(베이스 고르는 법 등)은 일반 베이스용 — 옵션이 고정된 세트·유니크에는 안 붙인다.
 */
export function notesFor(notes: TypeNote[], types: string[], quality?: string, items: string[] = [], twoHanded = false): TypeNote[] {
  const fixed = quality === 'set' || quality === 'unique';
  return notes.filter(
    (n) =>
      (n.target.qualities ? !quality || n.target.qualities.includes(quality as never) : !fixed) &&
      (!n.target.types || n.target.types.some((t) => types.includes(t))) &&
      !n.target.excludeTypes?.some((t) => types.includes(t)) &&
      (!n.target.twoHanded || twoHanded) &&
      (!n.target.items || n.target.items.some((k) => items.includes(k))),
  );
}
