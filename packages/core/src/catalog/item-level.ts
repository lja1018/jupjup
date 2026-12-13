/**
 * 아이템 레벨(ilvl) → 접사 레벨(alvl).
 * 게임 데이터 파일에 없는 규칙 (커뮤니티 정리 공식) — TODO.md 에서 검증 대상.
 */

export const MAX_LEVEL = 99;

export interface LevelBase {
  /** qlvl */
  level: number;
  /** "magic lvl" */
  magicLevel: number;
}

export function affixLevel(itemLevel: number, base: LevelBase): number {
  let ilvl = Math.min(itemLevel, MAX_LEVEL);
  if (base.level > ilvl) ilvl = base.level;
  let alvl: number;
  if (base.magicLevel > 0) {
    alvl = ilvl + base.magicLevel;
  } else {
    const half = Math.floor(base.level / 2);
    alvl = ilvl < MAX_LEVEL - half ? ilvl - half : 2 * ilvl - MAX_LEVEL;
  }
  return Math.min(alvl, MAX_LEVEL);
}

/** alvl 이 접사의 레벨 범위 안인지 */
export function affixLevelFits(alvl: number, affix: { level: number; maxLevel?: number }): boolean {
  return alvl >= affix.level && (affix.maxLevel === undefined || alvl <= affix.maxLevel);
}

/**
 * 이 베이스에서 접사가 붙을 수 있는 ilvl 범위. 불가능하면 undefined.
 * alvl 은 ilvl 에 대해 단조 증가하므로 1~99 를 훑으면 충분하다.
 */
export function itemLevelRange(
  base: LevelBase,
  affix: { level: number; maxLevel?: number },
): { min: number; max: number } | undefined {
  let min: number | undefined;
  let max: number | undefined;
  for (let ilvl = 1; ilvl <= MAX_LEVEL; ilvl++) {
    if (affixLevelFits(affixLevel(ilvl, base), affix)) {
      min ??= ilvl;
      max = ilvl;
    }
  }
  return min === undefined || max === undefined ? undefined : { min, max };
}
