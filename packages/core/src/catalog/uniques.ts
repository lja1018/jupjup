import type { ItemBaseRecord, UniqueItemRecord } from '@jupjup/data';
import type { ModCondition, Rule } from '../rules/rule';
import type { Catalog } from './catalog';
import { flattenStats, resolveMod, splitPicks, type SplitStats, type StatRange } from './properties';
import { baseMaxSockets } from './sockets';

export type FixedQuality = 'set' | 'unique';

/** 유니크/세트 파일은 스킬을 이름으로 적는다 (예: "Bone Spear") → 스킬 ID 로 (접사·규칙과 같은 형태) */
function skillParamToId(catalog: Catalog, st: StatRange): StatRange {
  if (typeof st.param !== 'string') return st;
  const id = catalog.skillByName(st.param)?.id;
  return id === undefined ? st : { ...st, param: id };
}

/** 소켓 수를 베이스 상한으로 자른다 — 원본 값이 상한을 넘는 아이템이 있다 (예: 알두르의 운율 2~5, 자그드 스타 최대 3) */
function capSockets(catalog: Catalog, item: UniqueItemRecord, st: StatRange): StatRange {
  if (st.stat !== 'item_numsockets') return st;
  const cap = baseMaxSockets(catalog, item.baseCode);
  return cap === undefined || st.max <= cap ? st : { ...st, min: Math.min(st.min, cap), max: cap };
}

/** 원본 옵션 값 → 실제 아이템에 나오는 값 */
function itemStat(catalog: Catalog, item: UniqueItemRecord, st: StatRange): StatRange {
  return capSockets(catalog, item, skillParamToId(catalog, st));
}

/** 세트/유니크 아이템의 옵션 전부 (굴림 범위 포함, 무작위 묶음은 후보 전부) */
export function uniqueStats(catalog: Catalog, item: UniqueItemRecord): StatRange[] {
  return flattenStats(item.mods.map((m) => resolveMod(catalog, m))).map((st) => itemStat(catalog, item, st));
}

/** 세트/유니크 아이템의 옵션을 고정 옵션과 무작위 옵션(묶음마다 후보 중 하나)으로 */
export function uniqueSplitStats(catalog: Catalog, item: UniqueItemRecord): SplitStats {
  const { fixed, picks } = splitPicks(item.mods.map((m) => resolveMod(catalog, m)));
  const ids = (list: StatRange[]) => list.map((st) => itemStat(catalog, item, st));
  return { fixed: ids(fixed), picks: picks.map((candidates) => candidates.map(ids)) };
}

/** 세트 보너스 하나. items = 같은 세트를 몇 개 착용하면 붙는지, with = 개수 대신 함께 착용할 아이템 */
export interface SetBonusStats {
  items: number;
  with?: UniqueItemRecord;
  stats: StatRange[];
}

/** 세트 아이템의 보너스: own = 이 아이템에만 붙는 것, whole = 세트 전체 (마지막이 전부 착용). 세트가 아니면 undefined */
export function uniqueSetBonuses(catalog: Catalog, item: UniqueItemRecord): { own: SetBonusStats[]; whole: SetBonusStats[]; size: number } | undefined {
  if (item.kind !== 'set' || !item.setKey) return undefined;
  const all = catalog.data.uniques ?? [];
  const statsOf = (mods: UniqueItemRecord['mods']) => flattenStats(mods.map((m) => resolveMod(catalog, m))).map((st) => skillParamToId(catalog, st));
  const size = new Set(all.filter((u) => u.kind === 'set' && u.setKey === item.setKey).map((u) => u.key)).size;
  const set = catalog.data.sets?.find((s) => s.key === item.setKey);
  const own = (item.setBonus ?? []).map((b) => {
    const other = b.with === undefined ? undefined : all.find((u) => u.kind === 'set' && u.key === b.with);
    return { items: b.items, ...(other ? { with: other } : {}), stats: statsOf(b.mods) };
  });
  // 마지막 개수 보너스가 전부 착용과 같은 세트(고아의 부름)는 하나로
  const last = (set?.partial ?? []).filter((x) => x.items >= size).flatMap((x) => x.mods);
  const complete = [...last, ...(set?.full ?? [])];
  const whole = [...(set?.partial ?? []).filter((x) => x.items < size).map((x) => ({ items: x.items, stats: statsOf(x.mods) })), ...(complete.length ? [{ items: size, stats: statsOf(complete) }] : [])];
  return { own, whole, size };
}

/** 이 베이스(또는 타입)에 나오는 세트/유니크 아이템 */
export function uniquesFor(
  catalog: Catalog,
  query: { baseCode?: string; typeCode?: string },
  kind: FixedQuality,
  keys?: string[],
): UniqueItemRecord[] {
  return (catalog.data.uniques ?? []).filter((u) => {
    if (u.kind !== kind || !u.spawnable) return false;
    if (keys?.length && !keys.includes(u.key)) return false;
    if (query.baseCode !== undefined) {
      // 업그레이드된 베이스로 물어봐도 원래 아이템이 걸리게 (예: 뱀브레이스 → 트래그울의 발톱)
      const b = catalog.base(u.baseCode);
      return u.baseCode === query.baseCode || b?.uberCode === query.baseCode || b?.ultraCode === query.baseCode;
    }
    if (query.typeCode === undefined) return true;
    const b = catalog.base(u.baseCode);
    return !!b && catalog.baseTypes(b).has(query.typeCode);
  });
}

/** 큐브 업그레이드 결과 베이스 (노멀/익셉셔널 → 엘리트). 이미 엘리트면 그대로 */
export function upgradedBase(catalog: Catalog, code: string): ItemBaseRecord | undefined {
  const b = catalog.base(code);
  if (!b) return undefined;
  return (b.ultraCode && catalog.base(b.ultraCode)) || b;
}

/** 업그레이드할 수 있는 베이스를 단계 순서로 (노멀 → [익셉셔널, 엘리트], 익셉셔널 → [엘리트], 엘리트 → []) */
export function upgradeSteps(catalog: Catalog, code: string): ItemBaseRecord[] {
  const b = catalog.base(code);
  const chain = [b?.normCode, b?.uberCode, b?.ultraCode];
  const at = chain.indexOf(code);
  return at < 0 ? [] : chain.slice(at + 1).flatMap((c) => (c && catalog.base(c)) || []);
}

export interface DefenseRange {
  min: number;
  max: number;
  baseCode: string;
}

/**
 * 세트/유니크 방어력 범위.
 * 계산 순서 (사용자 확인 2026-12-11): 베이스 방어 → 에테리얼 × 1.5 (내림) → × (1 + ED%) (내림) → + 고정 방어(ac)
 * - 방어 % (ED) 가 없으면: 베이스 방어 굴림(min~max)
 * - 방어 % 가 있으면: 베이스 최대 방어 + 1 (굴림 없음)
 * - 세트 부분 보너스(setBonus)에 방어 % 가 있어도 방어 % 가 있는 아이템으로 보아 최대 방어 + 1 고정
 *   (보너스 방어 % 는 착용 조건부라 표시 방어력엔 곱하지 않음) 예) 불멸왕의 영혼집 (600+1) + 400 = 1001
 * - 업그레이드: 새 베이스 방어를 다시 굴림(min~max, +1 없음), 옵션은 유지
 *   예) 마수(라이트 건틀릿) (11+1) × 1.3 + 10 = 25 / 업글(배틀 건틀릿) 39~47 × 1.3 + 10 = 60~71
 * - upgraded = 엘리트까지 한 번에, upgradedTo = 그 단계의 베이스까지만 (upgradeSteps 중 하나)
 * 검증: 그리스월드 333, 트래그울 발톱 97(업글)/띠 166/날개 271(업글), 자카룸의 전령 867(에테+업글) — 사용자 수치와 일치
 */
export function uniqueDefense(
  catalog: Catalog,
  item: UniqueItemRecord,
  opts: { upgraded?: boolean; upgradedTo?: string; ethereal?: boolean } = {},
): DefenseRange | undefined {
  const upgraded = opts.upgraded || opts.upgradedTo !== undefined;
  const base = opts.upgradedTo !== undefined ? catalog.base(opts.upgradedTo) : opts.upgraded ? upgradedBase(catalog, item.baseCode) : catalog.base(item.baseCode);
  if (!base?.armor) return undefined;
  const eth = (v: number) => (opts.ethereal ? Math.floor(v * 1.5) : v);
  const stats = uniqueStats(catalog, item);
  const sum = (stat: string) =>
    stats.filter((s) => s.stat === stat).reduce((a, s) => ({ min: a.min + s.min, max: a.max + s.max }), { min: 0, max: 0 });
  const flat = sum('armorclass');
  const ed = sum('item_armor_percent');
  const hasEd = stats.some((s) => s.stat === 'item_armor_percent');
  const bonusEd = (item.setBonus ?? []).some((b) =>
    flattenStats(b.mods.map((m) => resolveMod(catalog, m))).some((s) => s.stat === 'item_armor_percent'),
  );
  // ED 가 붙은(세트 보너스 포함) 원래 베이스는 최대 방어 + 1 로 고정, 업그레이드하면 새 베이스 방어를 다시 굴림
  const fixed = (hasEd || bonusEd) && !upgraded;
  const baseLo = fixed ? base.armor.maxAc + 1 : base.armor.minAc;
  const baseHi = fixed ? base.armor.maxAc + 1 : base.armor.maxAc;
  const lo = hasEd ? Math.floor((eth(baseLo) * (100 + ed.min)) / 100) : eth(baseLo);
  const hi = hasEd ? Math.floor((eth(baseHi) * (100 + ed.max)) / 100) : eth(baseHi);
  return { min: lo + flat.min, max: hi + flat.max, baseCode: base.code };
}

export function statMatches(s: StatRange, c: ModCondition): boolean {
  return s.stat === c.stat && (c.param === undefined || String(s.param) === String(c.param)) && (c.chance === undefined || (s.chance ?? 0) >= c.chance);
}

/** 조건 하나를 이 아이템의 옵션(같은 스탯 합산, 무작위 묶음은 후보 하나만)으로 채울 수 있는가 */
export function uniqueMeets({ fixed, picks }: SplitStats, c: ModCondition): boolean {
  let combos = [fixed.filter((s) => statMatches(s, c))];
  for (const candidates of picks) {
    const hits = candidates.map((stats) => stats.filter((s) => statMatches(s, c)));
    if (hits.some((h) => h.length)) combos = combos.flatMap((a) => hits.map((h) => [...a, ...h]));
  }
  return combos.some((hit) => {
    if (hit.length === 0) return false;
    const max = hit.reduce((a, s) => a + s.max, 0);
    const min = hit.reduce((a, s) => a + s.min, 0);
    return (c.min === undefined || max >= c.min) && (c.max === undefined || min <= c.max);
  });
}

export interface UniqueCheck {
  item: UniqueItemRecord;
  ok: boolean;
  /** 못 채우는 조건 번호 (wanted 순서) */
  unmet: number[];
  defense?: DefenseRange;
  defenseOk?: boolean;
}

/** 규칙을 세트/유니크 아이템 하나에 대해 판정 */
export function checkUniqueItem(catalog: Catalog, rule: Rule, item: UniqueItemRecord): UniqueCheck {
  const stats = uniqueSplitStats(catalog, item);
  const unmet = rule.wanted.flatMap((c, i) => (uniqueMeets(stats, c) ? [] : [i]));
  const out: UniqueCheck = { item, ok: unmet.length === 0, unmet };
  if (rule.defense) {
    const d = uniqueDefense(catalog, item, { upgraded: rule.defense.upgraded, ethereal: rule.target.ethereal });
    out.defense = d;
    out.defenseOk = !!d && d.max >= rule.defense.min;
    if (!out.defenseOk) out.ok = false;
  }
  return out;
}
