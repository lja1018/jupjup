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
  type DropKind,
  type DropOutcome,
  type DropQuery,
  type QualityBonus,
} from './table';

export interface DropOdds extends DropOutcome {
  /** 한 마리당 평균 개수 (1/754 = 754마리에 1개) */
  perKill: number;
}

/**
 * 한 마리당 평균 개수를 드롭 표를 따라 직접 계산한다 (굴려서 추정하지 않음). 많은 순.
 * 최대 6개 제한 때문에 "지금까지 k개 떨어졌을 확률"(counts[k])을 들고 표를 순서대로 훑는다.
 */
export function dropOdds(catalog: Catalog, query: DropQuery): DropOdds[] {
  const source = dropSource(catalog, query);
  if (!source) return [];
  const effective = effectivePlayers(query);
  /** 베이스 + 등급 보정 → 평균 개수 */
  const mass = new Map<string, { base: ItemBaseRecord; bonus: QualityBonus; n: number }>();

  /** counts 는 이 칸에 올 확률까지 곱해진 값. 돌려주는 것도 같은 크기 */
  const visit = (code: string, bonus: QualityBonus, counts: number[]): number[] => {
    const node = dropNode(catalog, code);
    if (!node) return counts;
    if (node.type !== 'table') {
      const alive = counts.reduce((n, p, k) => (k < MAX_DROPS ? n + p : n), 0);
      const entries: [ItemBaseRecord, number][] = node.type === 'base' ? [[node.base, 1]] : node.entries;
      const total = node.type === 'base' ? 1 : node.total;
      if (!total) return counts;
      for (const [base, w] of entries) {
        const key = `${base.code}|${bonus.unique}|${bonus.set}|${bonus.rare}|${bonus.magic}`;
        const m = mass.get(key);
        if (m) m.n += (alive * w) / total;
        else mass.set(key, { base, bonus, n: (alive * w) / total });
      }
      return counts.map((p, k) => (k === MAX_DROPS ? p : 0) + (k > 0 ? counts[k - 1]! : 0));
    }
    const { table, total } = node;
    const merged = mergeBonus(bonus, table.quality);
    if (table.picks < 0) {
      let left = -table.picks;
      for (const [child, times] of table.items) {
        for (let i = 0; i < times && left > 0; i++, left--) counts = visit(child, merged, counts);
      }
      return counts;
    }
    const none = noDropWeight(table.noDrop, total, effective);
    for (let i = 0; i < table.picks; i++) {
      const next = counts.map((p) => (p * none) / (none + total));
      for (const [child, w] of table.items) {
        const after = visit(child, merged, counts.map((p) => (p * w) / (none + total)));
        after.forEach((p, k) => (next[k]! += p));
      }
      counts = next;
    }
    return counts;
  };
  visit(source.table, NO_BONUS, [1, ...Array<number>(MAX_DROPS).fill(0)]);

  const out = new Map<string, DropOdds>();
  const add = (o: DropOutcome, n: number) => {
    if (n <= 0) return;
    const prev = out.get(o.key);
    if (prev) prev.perKill += n;
    else out.set(o.key, { ...o, perKill: n });
  };
  const addKind = (kind: DropKind, n: number) => add(plainOutcome(kind), n);
  for (const { base, bonus, n } of mass.values()) {
    const ungraded = ungradedOutcome(catalog, base);
    if (ungraded) {
      add(ungraded, n);
      continue;
    }
    const r = qualityRolls(catalog, base, source.itemLevel, query.magicFind, bonus);
    let left = n;
    for (const kind of ['unique', 'set'] as const) {
      const hit = left * r[kind];
      left -= hit;
      const { items, total } = fixedCandidates(catalog, base, kind, source);
      for (const [u, w] of items) add(fixedOutcome(u), (hit * w) / total);
      if (!items.length) addKind(kind === 'unique' ? failedUnique(catalog, base) : 'magic', hit);
    }
    addKind('rare', left * r.rare);
    left *= 1 - r.rare;
    addKind('magic', left * r.magic);
    addKind('normal', left * (1 - r.magic));
  }
  return [...out.values()].sort((a, b) => b.perKill - a.perKill);
}
