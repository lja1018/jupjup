import type { RuleTarget } from './rule';

/**
 * "붙을 수는 있지만 값어치 없는 옵션"과 그 이유 (packages/rules/not-valuable.json).
 * 규칙(값어치 있음)과 분리해서, 감정 화면에서 이유를 보여 주는 데 쓴다.
 * 예: 매직 서클릿 소서리스 번개 기술 +3 → "유니크 다이어뎀이 너무 좋아서 안 쓰임"
 */
export interface NotValuableEntry {
  id: string;
  target: RuleTarget;
  stat: string;
  param?: string | number;
  reason: string;
  source?: string;
}

/** 이 아이템(타입 체인·등급)의 이 스탯에 해당하는 항목 */
export function notValuableFor(
  entries: NotValuableEntry[],
  types: string[],
  quality: string,
  stat: string,
  param?: string | number,
): NotValuableEntry[] {
  return entries.filter(
    (e) =>
      e.stat === stat &&
      (e.param === undefined || String(e.param) === String(param)) &&
      (!e.target.qualities || e.target.qualities.includes(quality as never)) &&
      (!e.target.types || e.target.types.some((t) => types.includes(t))),
  );
}
