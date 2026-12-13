import type { AffixModRecord } from '@jupjup/data';
import type { Catalog } from './catalog';

/** 스탯 하나에 붙는 값의 범위 */
export interface StatRange {
  /** ItemStatCost 의 Stat 이름 (규칙의 ModCondition.stat 과 같은 이름) */
  stat: string;
  min: number;
  max: number;
  /** 스킬 ID/이름, 스킬 탭, 클래스 번호 등 */
  param?: string | number;
  /** 스킬 발동(func 11): 발동 확률 % */
  chance?: number;
  /** 충전 스킬(func 19): 충전 횟수 */
  charges?: number;
  /** 무작위로 하나 붙는 param 의 범위: 클래스 번호(지옥불 횃불) 또는 스킬 ID(오르무스의 장포). 이때 param 은 없다 */
  random?: { from: number; to: number };
}

export type ResolvedMod =
  | { kind: 'stats'; property: string; stats: StatRange[] }
  /**
   * 속성 묶음 (PropertyGroups.txt).
   * - mode 'all'  : PickMode 0 — 후보 전부 적용 (chance 무시)
   * - mode 'pick' : PickMode 1(카드 뽑기)/2(주사위) — chance 를 가중치로 후보 중에서 골라 적용
   * 접사 mod 의 min/max 가 묶음에서 무엇을 뜻하는지는 문서에 없음 → picks 에 원본 값 보존 (TODO.md)
   */
  | {
      kind: 'group';
      group: string;
      mode: 'all' | 'pick';
      pickMode: number;
      picks: { min: number; max: number };
      candidates: (ResolvedMod & { chance: number })[];
    }
  | { kind: 'unknown'; property: string; reason: string };

/** func 5/6/7 은 Properties 에 스탯이 적혀 있지 않고 게임 코드에 고정되어 있다 */
const IMPLICIT_STATS: Record<number, string[]> = {
  5: ['mindamage', 'secondary_mindamage', 'item_throw_mindamage'],
  6: ['maxdamage', 'secondary_maxdamage', 'item_throw_maxdamage'],
  7: ['item_maxdamage_percent', 'item_mindamage_percent'],
  20: ['item_indesctructible'],
};

/**
 * 레벨 비례 스탯의 "레벨당" 값 (예: 방어력 30 → 3.75). 레벨 비례가 아니면 undefined.
 * 나눗수 = 2^(ItemStatCost op param): 명중률 계열은 2, 나머지는 8
 */
export function perLevelValue(catalog: Catalog, stat: string, value: number): number | undefined {
  const rec = catalog.stat(stat);
  if (rec?.opBase !== 'level' || rec.opParam === undefined) return undefined;
  return value / 2 ** rec.opParam;
}

function toParam(p: string | undefined): string | number | undefined {
  if (p === undefined || p === '') return undefined;
  const n = Number(p);
  return Number.isNaN(n) ? p : n;
}

/** 접사의 mod 하나 → 실제 스탯 범위 */
export function resolveMod(catalog: Catalog, mod: AffixModRecord): ResolvedMod {
  if (mod.propertyGroup) return resolveGroup(catalog, mod);
  return resolveProperty(catalog, mod.property, mod.min, mod.max, toParam(mod.param));
}

function resolveProperty(
  catalog: Catalog,
  code: string,
  min: number,
  max: number,
  param: string | number | undefined,
): ResolvedMod {
  const prop = catalog.property(code);
  if (!prop) return { kind: 'unknown', property: code, reason: '속성 코드 없음' };

  const stats: StatRange[] = [];
  const push = (r: StatRange) => {
    if (catalog.stat(r.stat)) stats.push(r);
  };

  for (const entry of prop.stats) {
    const implicit = IMPLICIT_STATS[entry.func];
    if (implicit) {
      const value = entry.func === 20 ? { min: 1, max: 1 } : { min, max };
      for (const stat of implicit) push({ stat, ...value });
      continue;
    }
    const stat = entry.stat;
    if (!stat) continue;
    switch (entry.func) {
      case 10: // 스킬 탭: param = 탭 번호
      case 22: // 단일 스킬(oskill): param = 스킬
        push(withParam({ stat, min, max }, param));
        break;
      case 11: // 스킬 발동: param = 스킬, min = 확률, max = 레벨
        push(withParam({ stat, min: max, max, chance: min }, param));
        break;
      case 19: // 충전 스킬: param = 스킬, min = 충전 수, max = 레벨
        push(withParam({ stat, min: max, max, charges: min }, param));
        break;
      case 12: // 무작위 스킬: param = 레벨, min~max = 스킬 ID 범위
        if (typeof param === 'number') push({ stat, min: param, max: param, random: { from: min, to: max } });
        break;
      case 36: // 무작위 클래스 스킬: Properties 의 val = 레벨, min~max = 클래스 번호 범위
        if (entry.val !== undefined) push({ stat, min: entry.val, max: entry.val, random: { from: min, to: max } });
        break;
      case 15: // 고정 최소값 (원소 최소 피해)
        push({ stat, min, max: min });
        break;
      case 16: // 고정 최대값 (원소 최대 피해)
        push({ stat, min: max, max });
        break;
      case 17: {
        // param 이 있으면 param 이 값 (레벨당 수치, 냉기/독 지속시간), 없으면 min~max
        if (typeof param === 'number') push({ stat, min: param, max: param });
        else push({ stat, min, max });
        break;
      }
      case 14: {
        // 소켓: param 이 있으면 param 개 (장인의 3, 보석공의 4), 없으면 min~max (기계공의 1~2). 베이스 상한은 별도
        if (typeof param === 'number' && param > 0) push({ stat, min: param, max: param });
        else push({ stat, min, max });
        break;
      }
      case 21: // 클래스 스킬: Properties 의 val = 클래스 번호
        push(withParam({ stat, min, max }, entry.val));
        break;
      default: {
        // 1(값), 2(%), 3(앞과 같은 값), 8(속도), 14(소켓) …
        const takesParam = (catalog.stat(stat)?.saveParamBits ?? 0) > 0;
        push(takesParam ? withParam({ stat, min, max }, param) : { stat, min, max });
      }
    }
  }
  if (stats.length === 0) return { kind: 'unknown', property: code, reason: '해석 가능한 스탯 없음' };
  return { kind: 'stats', property: code, stats };
}

function resolveGroup(catalog: Catalog, mod: AffixModRecord, seen = new Set<string>()): ResolvedMod {
  const group = catalog.propertyGroup(mod.property);
  if (!group) return { kind: 'unknown', property: mod.property, reason: '속성 묶음 없음' };
  if (seen.has(group.code)) return { kind: 'unknown', property: group.code, reason: '속성 묶음 순환 참조' };
  seen.add(group.code);
  return {
    kind: 'group',
    group: group.code,
    mode: group.pickMode === 0 ? 'all' : 'pick',
    pickMode: group.pickMode,
    picks: { min: mod.min, max: mod.max },
    candidates: group.options.flatMap((o) => {
      // 묶음 안에 다시 묶음이 올 수 있다 (Prop# 은 properties 또는 PropertyGroups 코드)
      const inner =
        !catalog.property(o.property) && catalog.propertyGroup(o.property)
          ? resolveGroup(catalog, { property: o.property, propertyGroup: true, min: o.min, max: o.max }, seen)
          : undefined;
      if (inner) return [{ ...inner, chance: o.chance }];
      // param 범위(망령걸음: 기술 탭 21~23) = 그중 하나 → 후보를 나누고 가중치도 나눈다
      const params = group.pickMode === 0 ? [o.paramMin] : paramRange(o.paramMin, o.paramMax);
      return params.map((param) => ({ ...resolveProperty(catalog, o.property, o.min, o.max, param), chance: o.chance / params.length }));
    }),
  };
}

function paramRange(min: number | undefined, max: number | undefined): (number | undefined)[] {
  if (min === undefined || max === undefined || max <= min) return [min];
  return Array.from({ length: max - min + 1 }, (_, i) => min + i);
}

function withParam(r: StatRange, param: string | number | undefined): StatRange {
  return param === undefined ? r : { ...r, param };
}

/** ResolvedMod 들을 펼친 스탯 목록 (묶음은 후보 전부 포함) */
export function flattenStats(mods: ResolvedMod[]): StatRange[] {
  return mods.flatMap((m) =>
    m.kind === 'stats' ? m.stats : m.kind === 'group' ? flattenStats(m.candidates) : [],
  );
}

/** 옵션 목록을 항상 붙는 것과 무작위로 하나만 붙는 것으로 나눈 것 */
export interface SplitStats {
  fixed: StatRange[];
  /** 묶음마다: 후보 목록 (후보 하나 = 함께 붙는 스탯들). 묶음 하나에서 후보 하나만 붙는다 */
  picks: StatRange[][][];
}

/**
 * 무작위 묶음(mode 'pick')을 고정 옵션과 분리한다. mode 'all' 은 전부 적용이라 고정.
 * 묶음 mod 의 min/max 가 1~1 이 아니면 몇 개가 붙는지 모르므로(TODO.md) 나누지 않고 고정 쪽에 펼친다
 */
export function splitPicks(mods: ResolvedMod[]): SplitStats {
  const out: SplitStats = { fixed: [], picks: [] };
  for (const m of mods) {
    if (m.kind === 'group' && m.mode === 'pick' && m.picks.min === 1 && m.picks.max === 1) {
      out.picks.push(m.candidates.map((c) => flattenStats([c])));
    } else if (m.kind === 'group' && m.mode === 'all') {
      const inner = splitPicks(m.candidates);
      out.fixed.push(...inner.fixed);
      out.picks.push(...inner.picks);
    } else out.fixed.push(...flattenStats([m]));
  }
  return out;
}
