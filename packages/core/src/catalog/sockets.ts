import type { Catalog } from './catalog';

/**
 * 베이스의 최대 소켓 수 = min(베이스 gemsockets, 타입의 ilvl 구간별 MaxSockets). ilvl 모르면 가장 높은 구간.
 * 없는 베이스면 undefined
 */
export function baseMaxSockets(catalog: Catalog, baseCode: string, itemLevel?: number): number | undefined {
  const base = catalog.base(baseCode);
  if (!base) return undefined;
  const t = catalog.itemType(base.type);
  if (!t) return base.maxSockets;
  const [a, b, c] = t.maxSockets;
  const [t1, t2] = t.maxSocketsLevelThreshold;
  const byLevel = itemLevel === undefined ? Math.max(a, b, c) : itemLevel <= t1 ? a : itemLevel <= t2 ? b : c;
  return Math.min(base.maxSockets, byLevel);
}
