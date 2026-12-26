import type { ItemBaseRecord } from '@jupjup/data';
import type { Catalog } from '../catalog/catalog';
import {
  dropNode,
  dropSource,
  effectivePlayers,
  failedUnique,
  fixedCandidates,
  fixedOutcome,
  MAX_DROPS,
  mergeBonus,
  NO_BONUS,
  noDropWeight,
  plainOutcome,
  qualityRolls,
  ungradedOutcome,
  type DropOutcome,
  type DropQuery,
  type DropSource,
  type QualityBonus,
} from './table';

/** 0 이상 1 미만 */
export type Random = () => number;

/** 같은 씨앗이면 같은 결과가 나오는 난수 (mulberry32) */
export function seededRandom(seed: number): Random {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(items: [T, number][], total: number, random: Random): T | undefined {
  let n = Math.floor(random() * total);
  for (const [x, w] of items) if ((n -= w) < 0) return x;
  return undefined;
}

export interface DropCount extends DropOutcome {
  count: number;
}

/** kills 마리를 잡아 떨어진 것을 센다. 확률 계산(dropOdds)과 같은 표·규칙을 쓴다 */
export function rollDrops(catalog: Catalog, query: DropQuery, kills: number, random: Random): DropCount[] {
  const source = dropSource(catalog, query);
  if (!source) return [];
  const effective = effectivePlayers(query);
  const out = new Map<string, DropCount>();
  let dropped = 0;

  const drop = (base: ItemBaseRecord, bonus: QualityBonus) => {
    dropped++;
    const o = rollQuality(catalog, query, base, source, bonus, random);
    const prev = out.get(o.key);
    if (prev) prev.count++;
    else out.set(o.key, { ...o, count: 1 });
  };
  const visit = (code: string, bonus: QualityBonus) => {
    const node = dropNode(catalog, code);
    if (!node || dropped >= MAX_DROPS) return;
    if (node.type === 'base') return drop(node.base, bonus);
    if (node.type === 'auto') {
      const base = pick(node.entries, node.total, random);
      return base && drop(base, bonus);
    }
    const { table, total } = node;
    const merged = mergeBonus(bonus, table.quality);
    if (table.picks < 0) {
      let left = -table.picks;
      for (const [child, times] of table.items) for (let i = 0; i < times && left > 0; i++, left--) visit(child, merged);
      return;
    }
    const none = noDropWeight(table.noDrop, total, effective);
    for (let i = 0; i < table.picks && dropped < MAX_DROPS; i++) {
      // NoDrop 이면 undefined
      const child = pick([[undefined, none], ...table.items], none + total, random);
      if (child !== undefined) visit(child, merged);
    }
  };
  for (let i = 0; i < kills; i++) {
    dropped = 0;
    visit(source.table, NO_BONUS);
  }
  return [...out.values()];
}

function rollQuality(catalog: Catalog, query: DropQuery, base: ItemBaseRecord, source: DropSource, bonus: QualityBonus, random: Random): DropOutcome {
  const ungraded = ungradedOutcome(catalog, base);
  if (ungraded) return ungraded;
  const r = qualityRolls(catalog, base, source.itemLevel, query.magicFind, bonus);
  for (const kind of ['unique', 'set'] as const) {
    if (random() >= r[kind]) continue;
    const { items, total } = fixedCandidates(catalog, base, kind, source);
    const u = pick(items, total, random);
    return u ? fixedOutcome(u) : plainOutcome(kind === 'unique' ? failedUnique(catalog, base) : 'magic');
  }
  if (random() < r.rare) return plainOutcome('rare');
  return plainOutcome(random() < r.magic ? 'magic' : 'normal');
}
