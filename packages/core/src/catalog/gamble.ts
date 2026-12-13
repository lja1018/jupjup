import type { GambleOdds, ItemBaseRecord } from '@jupjup/data';
import { matchesQuery } from '../i18n/search';
import type { Catalog } from './catalog';
import { MAX_LEVEL } from './item-level';
import { baseAliases, TYPE_ALIASES, TYPE_LABELS_KO, typeLabel } from './type-labels';

/**
 * 도박. 목록과 확률 값은 게임 데이터(Gamble.txt, DifficultyLevels.txt), 결과 ilvl 과 계산 방식은
 * 커뮤니티에 정리된 규칙 — TODO.md 검증 대상.
 */

/** 결과 ilvl = 캐릭터 레벨 −5 ~ +4 (최소 5, 최대 99) */
export function gambleItemLevels(characterLevel: number): { min: number; max: number } {
  const clamp = (v: number) => Math.min(Math.max(v, 5), MAX_LEVEL);
  return { min: clamp(characterLevel - 5), max: clamp(characterLevel + 4) };
}

export function gambleBases(catalog: Catalog): ItemBaseRecord[] {
  return (catalog.data.gamble?.baseCodes ?? []).flatMap((c) => catalog.base(c) ?? []);
}

/** 결과 등급 확률 (0~1). 나머지는 모두 매직 */
export function gambleQualityChances(odds: GambleOdds): Record<'unique' | 'set' | 'rare' | 'magic', number> {
  const per = 100_000;
  return {
    unique: odds.unique / per,
    set: odds.set / per,
    rare: odds.rare / per,
    magic: (per - odds.unique - odds.set - odds.rare) / per,
  };
}

/**
 * 결과 베이스 단계 확률 (0~1): 단계마다 ((ilvl − 그 단계 베이스의 qlvl) × 값 + 1) / 10000.
 * 엘리트는 익셉셔널에 성공한 뒤 다시 굴린다.
 */
export function gambleTierChances(
  catalog: Catalog,
  odds: GambleOdds,
  base: ItemBaseRecord,
  itemLevel: number,
): Record<'normal' | 'exceptional' | 'elite', number> {
  const roll = (code: string | undefined, rate: number) => {
    const target = code && code !== base.code ? catalog.base(code) : undefined;
    if (!target || itemLevel < target.level) return 0;
    return Math.min(((itemLevel - target.level) * rate + 1) / 10_000, 1);
  };
  const upgraded = roll(base.uberCode, odds.uber);
  const elite = upgraded * roll(base.ultraCode, odds.ultra);
  return { normal: 1 - upgraded, exceptional: upgraded - elite, elite };
}

/** 표시할 종류: 한글 이름이 없는 종류(shie)는 이름이 있는 상위 종류(shld 방패) */
export function gambleTypeCode(catalog: Catalog, base: ItemBaseRecord): string {
  return catalog.typeChain(base.type).find((c) => TYPE_LABELS_KO[c]) ?? base.type;
}

/** 도박 목록 검색: 베이스 이름, 종류 이름, 승급 결과 이름 ("아콘 플레이트"·"아칸" → 라이트 플레이트: 무엇을 사야 하는지) */
export function searchGamble(catalog: Catalog, query: string): ItemBaseRecord[] {
  return gambleBases(catalog).filter(
    (b) =>
      [b, catalog.base(b.uberCode ?? ''), catalog.base(b.ultraCode ?? '')].some((x) => x && matchesQuery(x.name, query, baseAliases(x.code, x.name))) ||
      catalog.typeChain(b.type).some((c) => TYPE_LABELS_KO[c] && matchesQuery(typeLabel(catalog, c), query, TYPE_ALIASES[c])),
  );
}
