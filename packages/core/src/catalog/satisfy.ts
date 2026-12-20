import type { ItemBaseRecord } from '@jupjup/data';
import type { CraftFamily } from '../model/item';
import type { Catalog } from './catalog';
import { craftOptions, type CraftOption } from './crafts';
import {
  affixesConflict,
  possibleAffixes,
  type PossibleAffix,
  type PossibleAffixesResult,
  type PossibleAffixQuery,
} from './possible';
import { flattenStats, type StatRange } from './properties';
import type { ModCondition, Rule } from '../rules/rule';
import { baseMaxSockets } from './sockets';
import { checkUniqueItem, uniquesFor, type FixedQuality, type UniqueCheck } from './uniques';

/**
 * 조건 하나를 채우는 출처.
 * plus: 일반 접사 + 오토 모드 (또는 접두 + 접미)에 같은 스탯이 있어 값을 합쳐야 조건을 채우는 경우 (예: 투창 기술 +3 접두 + +3 오토 = 6)
 * fixed: 크래프트 고정 옵션이 같은 스탯에 더해 주는 몫 (예: 캐스터 목걸이 패캐 = 고정 5~10 + 접사 10)
 */
export type ConditionSource =
  | { kind: 'affix'; affix: PossibleAffix; stat: StatRange; plus?: { affix: PossibleAffix; stat: StatRange }; fixed?: StatRange }
  /** 크래프트 고정 옵션만으로 충족 (접사 자리를 쓰지 않음) */
  | { kind: 'craft'; stat: StatRange }
  | { kind: 'staffMod'; skillId: number }
  /** 합계 조건: 스탯마다 한 출처씩 골라 합이 min 이상 */
  | { kind: 'sum'; parts: { affix: PossibleAffix; stat: StatRange }[]; fixed?: StatRange[] };

/**
 * 이 아이템이 가질 수 있는 최대 소켓 수.
 * 베이스: baseMaxSockets().
 * 타입만: 그 타입(하위 포함) 베이스들 중 최댓값.
 * 등급(매직/레어)에 따른 소켓 제한은 데이터에 없어 반영 안 함 — TODO.md
 * only: 타입 조회일 때 이 베이스들만 (크래프트 레시피의 베이스)
 */
export function maxSocketsFor(catalog: Catalog, query: PossibleAffixQuery, only?: ReadonlySet<string>): number {
  const forBase = (code: string): number => baseMaxSockets(catalog, code, query.itemLevel) ?? 0;
  if (query.baseCode !== undefined) return forBase(query.baseCode);
  if (query.typeCode === undefined) return 0;
  let best = 0;
  for (const b of catalog.data.bases) {
    if (!b.spawnable || (only && !only.has(b.code))) continue;
    if (!catalog.typeChain(b.type).includes(query.typeCode)) continue;
    best = Math.max(best, forBase(b.code));
  }
  return best;
}

export function socketsFit(max: number, want: Rule['sockets']): boolean {
  if (!want) return true;
  return want.min === undefined || max >= want.min;
}

export interface RuleCheck {
  /** 모든 조건을 한 아이템에서 동시에 만족할 수 있는가 */
  ok: boolean;
  /** ok 일 때: 조건 순서대로 한 가지 조합 예시 */
  assignment?: ConditionSource[];
  /** 혼자서도 만족할 출처가 없는 조건 번호 */
  unmet: number[];
  /** 각 조건은 가능하지만 개수 제한·그룹 충돌·ilvl 때문에 같이 못 붙는 경우 */
  conflict: boolean;
  /** 소켓 조건이 있을 때 충족 가능 여부 */
  socketsOk?: boolean;
  /** 대상 베이스 조건(oneHanded·excludeTypes)을 못 맞추면 false, 이유 */
  targetOk?: boolean;
  targetReason?: TargetMiss;
  /** 소켓을 채우는 방법: 소켓 접두사(드랍 시) / 라르주크 소켓 보상(드랍 후) */
  socketsVia?: 'affix' | 'larzuk' | 'normal';
  /** 방어력 조건 충족 여부 (노멀·상급 등 베이스 방어 기준) */
  defenseOk?: boolean;
  /** 세트/유니크가 아닐 때: 이 베이스(종류면 대상 베이스 중 최고)의 최대 방어 — baseDefenseMax */
  defenseMax?: number;
  /** 크래프트로 성립할 때: 성립하는 종류 전부 (assignment 는 그중 첫 번째 종류의 예시) */
  crafts?: CraftFamily[];
  /** 세트/유니크: 대상 아이템별 판정 */
  uniques?: UniqueCheck[];
}

/**
 * 라르주크 소켓 보상으로 뚫을 수 있는 최대 소켓 (사용자 확인, 2026-12-06):
 * 매직 1~2 랜덤, 레어/크래프트(유니크·세트 포함) 1 확정, 노멀 계열은 최대 소켓. 베이스 상한까지.
 * 이미 소켓이 있는 아이템에는 못 쓰므로 소켓 접두사와는 함께 쓰지 않는다.
 */
export function larzukSockets(quality: PossibleAffixQuery['quality'], baseMax: number): number {
  // 노멀 계열은 최대 소켓 (사용자 설명, TODO.md)
  if (quality === 'normal' || quality === 'superior') return baseMax;
  const n = quality === 'magic' ? 2 : 1;
  return Math.min(n, baseMax);
}

function matches(s: StatRange, c: ModCondition): boolean {
  return (
    s.stat === c.stat &&
    (c.param === undefined || String(s.param) === String(c.param)) &&
    !c.excludeParams?.some((x) => String(x) === String(s.param)) &&
    (c.chance === undefined || (s.chance ?? 0) >= c.chance) &&
    (c.min === undefined || s.max >= c.min) &&
    (c.max === undefined || s.min <= c.max)
  );
}

/** 같은 스탯·param 인지 (수치 무관) */
function sameStat(s: StatRange, c: ModCondition): boolean {
  return s.stat === c.stat && (c.param === undefined || String(s.param) === String(c.param));
}

/** 고정 옵션 없음 (기본값을 한 배열로 — 메모 키) */
const NO_FIXED: StatRange[] = [];
/** 가능 접사 결과 → 고정 옵션 → 조건(JSON) → 후보. 후보 목록은 공유하므로 고쳐 쓰지 않는다 */
const sourcesMemo = new WeakMap<PossibleAffixesResult, WeakMap<StatRange[], Map<string, ConditionSource[]>>>();

/**
 * 조건별 후보 출처. fixed = 크래프트 고정 옵션 (한 종류의 것).
 * 고정 옵션만으로 되면 그것만, 모자라면 고정 옵션의 몫을 뺀 나머지를 채울 접사를 찾는다.
 */
export function conditionSources(possible: PossibleAffixesResult, c: ModCondition, fixed: StatRange[] = NO_FIXED): ConditionSource[] {
  // 펼친 규칙들은 필수 조건을 공유해서, 한 아이템을 판정하는 동안 같은 조건의 후보를 여러 번 찾는다
  let byFixed = sourcesMemo.get(possible);
  if (!byFixed) sourcesMemo.set(possible, (byFixed = new WeakMap()));
  let byCond = byFixed.get(fixed);
  if (!byCond) byFixed.set(fixed, (byCond = new Map()));
  const key = JSON.stringify(c);
  let out = byCond.get(key);
  if (!out) byCond.set(key, (out = findConditionSources(possible, c, fixed)));
  return out;
}

function findConditionSources(possible: PossibleAffixesResult, c: ModCondition, fixed: StatRange[]): ConditionSource[] {
  if (c.sumStats) return sumSources(possible, c, fixed);
  if (c.colored) return affixSources(possible, c); // 고정 옵션은 색을 바꾸지 않음
  const alone = fixed.find((s) => matches(s, c));
  if (alone) return [{ kind: 'craft', stat: alone }];
  // 스킬 발동은 같은 옵션끼리도 더해지지 않음
  const base = fixed.find((s) => sameStat(s, c) && s.chance === undefined);
  if (!base) return affixSources(possible, c);
  const rest: ModCondition = { ...c };
  if (c.min !== undefined) rest.min = c.min - base.max;
  if (c.max !== undefined) rest.max = c.max - base.min;
  if (c.best !== undefined) rest.best = c.best - base.max;
  return affixSources(possible, rest).map((s) => (s.kind === 'affix' ? { ...s, fixed: base } : s));
}

function affixSources(possible: PossibleAffixesResult, c: ModCondition): ConditionSource[] {
  const out: ConditionSource[] = [];
  // 수치 무관(min 1)인데 으뜸이 접사 하나로는 안 나오는 값이면 접두 + 접미가 둘 다 붙은 것을 말한다
  // (라뎀참 2-99 = 접두 1-71 + 접미 1-28). 하나만 붙은 것은 다른 조건이므로 후보에서 뺀다
  if (c.min !== undefined && c.min <= 1 && c.max === undefined && c.best !== undefined && !c.colored) {
    const of = (list: PossibleAffix[]) => list.flatMap((affix) => flattenStats(affix.mods).filter((s) => matches(s, c)).slice(0, 1).map((stat) => ({ affix, stat })));
    const [pre, suf] = [of(possible.prefixes), of(possible.suffixes)];
    const top = (xs: { stat: StatRange }[]) => Math.max(0, ...xs.map((x) => x.stat.max));
    if (top([...pre, ...suf, ...of([...possible.autoMods, ...possible.superiorMods])]) < c.best && top(pre) + top(suf) >= c.best && pre.length && suf.length) {
      // 높은 단계 조합부터 — 예시(assignment)가 으뜸이 나오는 접두·접미가 되도록
      const rank = (x: (typeof pre)[number], y: (typeof pre)[number]) => y.stat.max - x.stat.max || y.affix.affix.level - x.affix.affix.level;
      const sufs = [...suf].sort(rank);
      return [...pre].sort(rank).flatMap((p) => sufs.map((plus): ConditionSource => ({ kind: 'affix', ...p, plus })));
    }
  }
  for (const affix of [...possible.prefixes, ...possible.suffixes, ...possible.autoMods, ...possible.superiorMods]) {
    if (c.colored && !affix.affix.transformColor) continue;
    const stat = flattenStats(affix.mods).find((s) => matches(s, c));
    if (stat) out.push({ kind: 'affix', affix, stat });
  }
  if (c.colored) return out; // 색 조건은 단일 접사 + 스태프 모드 제외
  // 합산: 일반 접사 + 오토 모드 (같은 스탯은 더해짐). 최소치 조건일 때만, 혼자서는 모자란 조합
  if (c.min !== undefined) {
    const withStat = (list: PossibleAffix[]) =>
      list.flatMap((a) => {
        const s = flattenStats(a.mods).find((x) => sameStat(x, c));
        return s ? [{ affix: a, stat: s }] : [];
      });
    const autos = withStat(possible.autoMods);
    const sufs = withStat(possible.suffixes);
    const pairs: [ReturnType<typeof withStat>[0], ReturnType<typeof withStat>[0]][] = [];
    for (const main of withStat([...possible.prefixes, ...possible.suffixes])) for (const auto of autos) pairs.push([main, auto]);
    // 접두 + 접미 합산 (예: 매찬 접두 15 + 접미 25 = 40)
    for (const main of withStat(possible.prefixes)) for (const suf of sufs) pairs.push([main, suf]);
    // 접두 + 접두 합산 (레어: 다른 그룹 접두사끼리, 예: 포악한 200 + 달인의 150 = 증뎀 350). 그룹 충돌은 feasible 에서 걸러짐
    const pres = withStat(possible.prefixes);
    for (let i = 0; i < pres.length; i++) {
      for (let j = i + 1; j < pres.length; j++) {
        if (pres[i]!.affix.affix.group !== pres[j]!.affix.affix.group) pairs.push([pres[i]!, pres[j]!]);
      }
    }
    {
      for (const [main, auto] of pairs) {
        const sumMax = main.stat.max + auto.stat.max;
        const sumMin = main.stat.min + auto.stat.min;
        if (sumMax < c.min || main.stat.max >= c.min || auto.stat.max >= c.min) continue;
        if (c.max !== undefined && sumMin > c.max) continue;
        out.push({ kind: 'affix', affix: main.affix, stat: main.stat, plus: auto });
      }
    }
  }
  const sm = possible.staffMods;
  if (
    sm &&
    c.stat === sm.stat &&
    (c.min === undefined || sm.level.max >= c.min) &&
    (c.max === undefined || sm.level.min <= c.max)
  ) {
    for (const sk of sm.skills) {
      if (c.excludeParams?.some((x) => String(x) === String(sk.id))) continue;
      if (c.param === undefined || String(sk.id) === String(c.param)) out.push({ kind: 'staffMod', skillId: sk.id });
    }
  }
  return out;
}

/**
 * 대상 종류·등급 전체에서 이 조건의 스탯이 가질 수 있는 범위 (규칙 편집기의 "가능 범위", 새 조건의 기본 최소치).
 * 접사 하나 기준이고, 크래프트는 고정 옵션을 더한다 (캐스터 목걸이 패캐: 고정 5~10 + 접사 10 → 5~20).
 */
export function conditionRange(catalog: Catalog, target: Rule['target'], qualities: PossibleAffixQuery['quality'][], c: ModCondition): { min: number; max: number } | null {
  let lo = Infinity;
  let hi = -Infinity;
  const add = (min: number, max: number) => {
    lo = Math.min(lo, min);
    hi = Math.max(hi, max);
  };
  for (const typeCode of target.types ?? []) {
    for (const quality of qualities) {
      const res = possibleAffixes(catalog, { typeCode, quality });
      const random = flattenStats([...res.prefixes, ...res.suffixes, ...res.autoMods].flatMap((p) => p.mods)).filter((s) => sameStat(s, c));
      const crafts = allowedCrafts(res.crafts, target);
      for (const fixed of crafts ? crafts.map((o) => o.fixed) : [[]]) {
        const base = fixed.find((s) => sameStat(s, c));
        if (base) add(base.min, base.max);
        for (const s of random) {
          if (base && base.chance === undefined) add(base.min, base.max + s.max);
          else add(s.min, s.max);
        }
      }
      const sm = res.staffMods;
      if (sm && c.stat === sm.stat && (c.param === undefined || sm.skills.some((k) => String(k.id) === String(c.param)))) add(sm.level.min, sm.level.max);
    }
  }
  return lo === Infinity ? null : { min: lo, max: hi };
}

/** 합계 조건 후보: 스탯 부분집합마다 스탯별 접사 하나씩, 최대치 합이 min 이상인 조합 (스탯별 최고 단계 위주로 개수 제한) */
function sumSources(possible: PossibleAffixesResult, c: ModCondition, fixed: StatRange[]): ConditionSource[] {
  const all = [...possible.prefixes, ...possible.suffixes, ...possible.autoMods, ...possible.superiorMods];
  const w = (i: number) => c.sumWeights?.[i] ?? 1;
  const per = c.sumStats!.map((stat, i) =>
    all
      .flatMap((affix) => flattenStats(affix.mods).filter((s) => s.stat === stat).map((s) => ({ affix, stat: s, w: w(i) })))
      .sort((a, b) => b.stat.max - a.stat.max)
      .slice(0, 4),
  );
  // 크래프트 고정 옵션은 항상 붙어 있으므로 합과 줄 수에 먼저 넣는다
  const base = fixed.filter((s) => c.sumStats!.includes(s.stat));
  const baseSum = base.reduce((a, s) => a + s.max * w(c.sumStats!.indexOf(s.stat)), 0);
  const out: ConditionSource[] = [];
  const pick: { affix: PossibleAffix; stat: StatRange; w: number }[] = [];
  const walk = (i: number) => {
    if (out.length > 2000) return;
    if (i === per.length) {
      const sum = pick.reduce((a, p) => a + p.stat.max * p.w, baseSum);
      const lines = new Set([...base, ...pick.map((p) => p.stat)].map((s) => s.stat)).size;
      if (lines >= (c.sumMinCount ?? 1) && (c.min === undefined || sum >= c.min)) out.push({ kind: 'sum', parts: pick.map(({ affix, stat }) => ({ affix, stat })), ...(base.length ? { fixed: base } : {}) });
      return;
    }
    walk(i + 1); // 이 스탯 없이
    for (const p of per[i]!) {
      pick.push(p);
      walk(i + 1);
      pick.pop();
    }
  };
  walk(0);
  // 접사 수가 적은 조합 먼저
  return out.sort((a, b) => (a as { parts: unknown[] }).parts.length - (b as { parts: unknown[] }).parts.length);
}

/**
 * 규칙의 조건들을 한 아이템에서 동시에 만족할 수 있는지 (백트래킹).
 * 제약: 접두·접미·합계 개수, 같은 접사/그룹 충돌, 스태프 모드 서로 다른 스킬 최대 3개,
 * 베이스를 알면 고른 접사들의 ilvl 범위가 겹칠 것. 한 접사가 여러 조건을 채울 수 있다 (예: 3/20/20).
 * fixed = 크래프트 고정 옵션 (한 종류의 것).
 */
export function checkConditions(possible: PossibleAffixesResult, wanted: ModCondition[], fixed: StatRange[] = NO_FIXED): RuleCheck {
  const candidates = wanted.map((c) => conditionSources(possible, c, fixed));
  const unmet = candidates.flatMap((c, i) => (c.length === 0 ? [i] : []));
  if (unmet.length > 0) return { ok: false, unmet, conflict: false };
  const assignment = assignSources(possible, candidates);
  return assignment ? { ok: true, assignment, unmet: [], conflict: false } : { ok: false, unmet: [], conflict: true };
}

/**
 * 색 조건(colored) 하나가 낼 수 있는 색 코드들 (transformcolor). 나머지 조건과 한 아이템에 같이 붙을 수 있는 접사만 본다 —
 * 콜뎀은 접두사(lblu)와 접미사(dblu)의 색이 다른데, 3함성 매직 검은 접두 자리가 차서 dblu 뿐이다.
 */
export function conditionColors(possible: PossibleAffixesResult, wanted: ModCondition[], index: number, fixed: StatRange[] = NO_FIXED): string[] {
  const candidates = wanted.map((c) => conditionSources(possible, c, fixed));
  const colors = new Set<string>();
  for (const src of candidates[index] ?? []) {
    const color = src.kind === 'affix' ? src.affix.affix.transformColor : undefined;
    if (!color || colors.has(color)) continue;
    if (assignSources(possible, candidates.map((c, i) => (i === index ? [src] : c)))) colors.add(color);
  }
  return [...colors];
}

/**
 * 매직 아이템이 조건을 모두 갖췄을 때 접사 때문에 바뀌는 색 (transformcolor). 정해지지 않으면 undefined.
 * 게임은 접미사의 색을 먼저 보고, 없으면 접두사의 색을 쓴다. 조건에 없는 접사는 아무것도 안 붙은 것으로 본다.
 * 레어는 접사가 여러 개라 조건만으로 색을 알 수 없어 쓰지 않는다.
 */
export function requiredAffixColor(possible: PossibleAffixesResult, wanted: ModCondition[]): string | undefined {
  const candidates = wanted.map((c) => conditionSources(possible, c, NO_FIXED));
  const feasible = candidates.map((list, i) => list.filter((src) => assignSources(possible, candidates.map((c, j) => (j === i ? [src] : c)))));
  const affixesOf = (src: ConditionSource) => (src.kind === 'affix' ? [src.affix, ...(src.plus ? [src.plus.affix] : [])] : src.kind === 'sum' ? src.parts.map((p) => p.affix) : []);
  for (const kind of ['suffix', 'prefix'] as const) {
    for (const list of feasible) {
      const colors = new Set(list.map((src) => affixesOf(src).find((a) => a.affix.kind === kind)?.affix.transformColor));
      if (colors.size > 1) return undefined;
      const [color] = colors;
      if (color) return color;
    }
  }
  return undefined;
}

/** 규칙의 색 조건이 대상 종류(또는 베이스)·등급 전체에서 낼 수 있는 색 코드들 */
export function ruleConditionColors(catalog: Catalog, rule: Rule, index: number): string[] {
  const { types, bases, qualities } = rule.target;
  const items = types?.length ? types.map((typeCode) => ({ typeCode })) : (bases ?? []).map((baseCode) => ({ baseCode }));
  const colors = new Set<string>();
  for (const item of items) {
    for (const quality of qualities ?? []) {
      if (quality !== 'magic' && quality !== 'rare' && quality !== 'crafted') continue;
      const possible = possibleAffixes(catalog, { ...item, quality });
      for (const fixed of allowedCrafts(possible.crafts, rule.target)?.map((o) => o.fixed) ?? [NO_FIXED]) {
        for (const color of conditionColors(possible, rule.wanted, index, fixed)) colors.add(color);
      }
    }
  }
  return [...colors];
}

/** 조건마다 후보 하나씩 골라 한 아이템에 같이 붙는 조합 (백트래킹). 없으면 undefined */
function assignSources(possible: PossibleAffixesResult, candidates: ConditionSource[][]): ConditionSource[] | undefined {
  const { limits } = possible;
  const staffMax = possible.staffMods?.maxCount ?? 0;
  const chosen: ConditionSource[] = [];

  const feasible = (): boolean => {
    const affixes = new Map<string, PossibleAffix>();
    const skills = new Set<number>();
    for (const s of chosen) {
      if (s.kind === 'affix') {
        affixes.set(s.affix.affix.id, s.affix);
        if (s.plus) affixes.set(s.plus.affix.affix.id, s.plus.affix);
      } else if (s.kind === 'sum') {
        for (const p of s.parts) affixes.set(p.affix.affix.id, p.affix);
      } else if (s.kind === 'staffMod') skills.add(s.skillId);
    }
    const all = [...affixes.values()];
    // 오토 모드는 하나만, 접두·접미 개수·그룹 충돌과 별개
    if (all.filter((a) => a.affix.kind === 'auto').length > 1) return false;
    // 상급 옵션도 하나만 (오토 모드와 별개)
    if (all.filter((a) => a.affix.kind === 'superior').length > 1) return false;
    const list = all.filter((a) => a.affix.kind !== 'auto' && a.affix.kind !== 'superior');
    const pre = list.filter((a) => a.affix.kind === 'prefix').length;
    const suf = list.length - pre;
    if (pre > limits.prefix || suf > limits.suffix || list.length > limits.total) return false;
    for (let i = 0; i < list.length; i++) {
      for (let j = i + 1; j < list.length; j++) {
        if (affixesConflict(list[i]!.affix, list[j]!.affix)) return false;
      }
    }
    const staffCount = chosen.filter((s) => s.kind === 'staffMod').length;
    if (skills.size !== staffCount || skills.size > staffMax) return false;
    const ranges = all.flatMap((a) => (a.itemLevel ? [a.itemLevel] : []));
    if (ranges.length > 0) {
      const lo = Math.max(...ranges.map((r) => r.min));
      const hi = Math.min(...ranges.map((r) => r.max));
      if (lo > hi) return false;
    }
    return true;
  };

  const search = (i: number): boolean => {
    if (i === candidates.length) return true;
    for (const src of candidates[i]!) {
      chosen.push(src);
      if (feasible() && search(i + 1)) return true;
      chosen.pop();
    }
    return false;
  };

  return search(0) ? [...chosen] : undefined;
}

/**
 * 규칙의 실제 조건 목록. 매직/레어/크래프트의 소켓은 접두사(기계공의·장인의·보석공의)로만 붙으므로
 * 소켓 조건을 item_numsockets 조건으로 바꿔 접사 개수·그룹 판정에 포함시킨다.
 */
export function effectiveConditions(rule: Rule): ModCondition[] {
  const min = rule.sockets?.orNone ? undefined : rule.sockets?.min;
  return min === undefined ? rule.wanted : [...rule.wanted, { stat: 'item_numsockets', min }];
}

/** 에테리얼은 내구도가 있는 무기·방어구만 (TODO.md: 그 외 에테리얼 불가 조건은 데이터에 없음) */
export function baseCanBeEthereal(b: ItemBaseRecord): boolean {
  return !b.noDurability && (b.category === 'weapon' || b.category === 'armor');
}

export type TargetMiss = 'hands' | 'excluded' | 'ethereal' | 'craft';

/**
 * 베이스 단위 대상 조건: oneHanded(양손 무기 제외)·twoHanded(양손 무기만), excludeTypes(예: 투척 무기 thro 제외).
 * 베이스를 알면 그 베이스로, 타입만이면 그 타입(하위 포함)에 조건을 맞는 베이스가 하나라도 있는지로 판정.
 * 크래프트 등급이면 (지정한 종류의) 레시피로 만들 수 있는 베이스인지도 본다.
 * 맞으면 undefined, 아니면 이유.
 */
export function targetMiss(catalog: Catalog, target: Rule['target'], query: PossibleAffixQuery): TargetMiss | undefined {
  const recipes = query.quality === 'crafted' ? allowedCrafts(craftOptions(catalog), target) : undefined;
  if (!recipes && !target.oneHanded && !target.twoHanded && !target.excludeTypes?.length && !target.ethereal && !target.bases?.length && !target.baseTiers?.length) return undefined;
  const miss = (code: string): TargetMiss | undefined => {
    const b = catalog.base(code);
    if (!b) return 'excluded';
    const chain = catalog.baseTypes(b);
    if (target.excludeTypes?.some((t) => chain.has(t))) return 'excluded';
    if (target.bases?.length && !target.bases.includes(b.code)) return 'excluded';
    if (target.baseTiers?.length && !target.baseTiers.includes(b.tier as 'normal')) return 'excluded';
    if (target.oneHanded && (!b.weapon || b.weapon.twoHanded)) return 'hands';
    if (target.twoHanded && !b.weapon?.twoHanded) return 'hands';
    if (target.ethereal && !baseCanBeEthereal(b)) return 'ethereal';
    if (recipes && !recipes.some((o) => o.baseCodes.has(b.code))) return 'craft';
    return undefined;
  };
  if (query.baseCode !== undefined) return miss(query.baseCode);
  if (query.typeCode === undefined) return 'excluded';
  const reasons = new Set<TargetMiss>();
  for (const b of catalog.data.bases) {
    if (!b.spawnable || !catalog.typeChain(b.type).includes(query.typeCode)) continue;
    const m = miss(b.code);
    if (m === undefined) return undefined;
    reasons.add(m);
  }
  // 다른 조건은 다 맞는데 레시피만 없는 베이스가 있으면 그게 이유
  return (['craft', 'excluded', 'hands', 'ethereal'] as const).find((r) => reasons.has(r)) ?? 'ethereal';
}

/** 규칙이 크래프트 종류를 지정했으면 그 종류만 */
export function allowedCrafts(options: CraftOption[] | undefined, target: Rule['target']): CraftOption[] | undefined {
  return target.crafts ? options?.filter((o) => target.crafts!.includes(o.family)) : options;
}

/** 조건 + 소켓 + 대상 베이스 조건까지 */
export function checkRuleWith(catalog: Catalog, possible: PossibleAffixesResult, rule: Rule, query: PossibleAffixQuery): RuleCheck {
  let check =
    query.quality === 'set' || query.quality === 'unique'
      ? checkRuleUnique(catalog, rule, query, query.quality)
      : possible.crafts
        ? checkRuleCrafted(catalog, possible, rule, query)
        : checkRuleAffixes(catalog, possible, rule, query);
  if (rule.defense && query.quality !== 'set' && query.quality !== 'unique') {
    const best = baseDefenseMax(catalog, rule, query);
    const defenseOk = best >= rule.defense.min;
    check = { ...check, ok: check.ok && defenseOk, defenseOk, defenseMax: best };
  }
  const miss = targetMiss(catalog, rule.target, query);
  return miss ? { ...check, ok: false, targetOk: false, targetReason: miss } : check;
}

/**
 * 세트/유니크가 아닌 아이템의 최대 방어력: 베이스 최대 방어 × 1.5 (에테, 내림) × (1 + 방어 %) (내림).
 * 방어 % = 상급은 으뜸 15, 매직·레어·크래프트는 규칙 조건의 방어 % 최솟값 (극딮 뚜껑: 200 → 조건을 모두 갖췄을 때의 방어).
 * 크래프트는 레시피가 있는 베이스만, 고정 방어 % (세이프티 10~30)가 규칙 조건보다 크면 그 최대치.
 * 방어 % 가 붙으면 베이스 최대 방어 + 1 에서 시작 (계산 순서는 uniqueDefense 와 같음). 타입만이면 대상 베이스 중 최댓값.
 */
export function baseDefenseMax(catalog: Catalog, rule: Rule, query: PossibleAffixQuery): number {
  return baseDefenseTable(catalog, rule, query)[0]?.defense ?? 0;
}

/** 대상 베이스별 최대 방어 (baseDefenseMax 와 같은 계산), 높은 순. 베이스 검색이면 그 베이스 하나 */
export function baseDefenseTable(catalog: Catalog, rule: Rule, query: PossibleAffixQuery): { code: string; defense: number }[] {
  const ruleEd = rule.wanted.filter((w) => w.stat === 'item_armor_percent' && !w.sumStats).reduce((a, w) => a + (w.min ?? 0), 0);
  const recipes = query.quality === 'crafted' ? allowedCrafts(craftOptions(catalog), rule.target) : undefined;
  const one = (code: string): number => {
    const fixedEd = (recipes ?? []).filter((o) => o.baseCodes.has(code)).flatMap((o) => o.fixed.filter((s) => s.stat === 'item_armor_percent').map((s) => s.max));
    const ed = query.quality === 'superior' ? 15 : query.quality === 'normal' ? 0 : Math.max(ruleEd, ...fixedEd);
    const b = catalog.base(code);
    if (!b?.armor) return 0;
    const raw = ed > 0 ? b.armor.maxAc + 1 : b.armor.maxAc;
    let v = rule.target.ethereal ? Math.floor(raw * 1.5) : raw;
    if (ed > 0) v = Math.floor((v * (100 + ed)) / 100);
    return v;
  };
  if (query.baseCode !== undefined) return [{ code: query.baseCode, defense: one(query.baseCode) }];
  const out: { code: string; defense: number }[] = [];
  for (const b of catalog.data.bases) {
    if (!b.spawnable || !b.armor || !query.typeCode || !catalog.typeChain(b.type).includes(query.typeCode)) continue;
    if (rule.target.bases?.length && !rule.target.bases.includes(b.code)) continue;
    if (rule.target.excludeTypes?.some((t) => catalog.typeChain(b.type).includes(t))) continue; // 극딮 뚜껑: 바바·드루 투구 제외
    if (rule.target.baseTiers?.length && !rule.target.baseTiers.includes(b.tier as never)) continue;
    if (recipes && !recipes.some((o) => o.baseCodes.has(b.code))) continue;
    out.push({ code: b.code, defense: one(b.code) });
  }
  return out.sort((a, b) => b.defense - a.defense);
}

/** 세트/유니크: 대상 아이템 중 하나라도 모든 조건(고정 옵션 범위·방어력·소켓)을 채우면 성립 */
function checkRuleUnique(catalog: Catalog, rule: Rule, query: PossibleAffixQuery, kind: FixedQuality): RuleCheck {
  const items = uniquesFor(catalog, query, kind, rule.target.items);
  const checks = items.map((u) => checkUniqueItem(catalog, rule, u));
  const hit = checks.find((c) => c.ok);
  const socketsOk = !rule.sockets?.min || rule.sockets.min <= (query.baseCode ? larzukSockets(query.quality, maxSocketsFor(catalog, query)) : 1);
  const unmet = checks.length ? rule.wanted.flatMap((_, i) => (checks.every((c) => c.unmet.includes(i)) ? [i] : [])) : rule.wanted.map((_, i) => i);
  return {
    ok: !!hit && socketsOk,
    assignment: [],
    unmet,
    conflict: false,
    ...(rule.sockets ? { socketsOk, socketsVia: 'larzuk' as const } : {}),
    uniques: checks,
  };
}

/** 크래프트: 종류마다 고정 옵션이 다르므로 하나씩 판정. 하나라도 되면 성립 */
function checkRuleCrafted(catalog: Catalog, possible: PossibleAffixesResult, rule: Rule, query: PossibleAffixQuery): RuleCheck {
  const checks = (allowedCrafts(possible.crafts, rule.target) ?? [])
    // 특정 베이스만 대상이면 그 베이스로 만들 수 있는 종류만
    .filter((o) => query.baseCode !== undefined || !rule.target.bases?.length || rule.target.bases.some((b) => o.baseCodes.has(b)))
    .map((craft) => ({ craft, check: checkRuleAffixes(catalog, possible, rule, query, craft) }));
  const hits = checks.filter((x) => x.check.ok);
  if (hits.length) return { ...hits[0]!.check, crafts: [...new Set(hits.map((x) => x.craft.family))] };
  // 어느 종류로도 안 됨: 조건을 가장 많이 채우는 종류 기준으로 이유를 보여 준다
  const nearest = checks.sort((a, b) => a.check.unmet.length - b.check.unmet.length)[0]?.check;
  return nearest ?? { ok: false, unmet: rule.wanted.map((_, i) => i), conflict: false };
}

function checkRuleAffixes(catalog: Catalog, possible: PossibleAffixesResult, rule: Rule, query: PossibleAffixQuery, craft?: CraftOption): RuleCheck {
  const conds = effectiveConditions(rule);
  const check = checkConditions(possible, conds, craft?.fixed);
  if (!rule.sockets) return check;
  // 노솟도 되면 소켓은 못 맞춰도 성립 (소켓 없는 아이템으로)
  if (rule.sockets.orNone) {
    const baseOk = socketsFit(maxSocketsFor(catalog, query, craft?.baseCodes), rule.sockets);
    const normalish = query.quality === 'normal' || query.quality === 'superior';
    return { ...check, socketsOk: true, ...(baseOk && normalish ? { socketsVia: 'normal' as const } : {}) };
  }
  const socketIndex = rule.wanted.length;
  const baseMax = maxSocketsFor(catalog, query, craft?.baseCodes);
  const baseOk = socketsFit(baseMax, rule.sockets);
  const affixOk = !check.unmet.includes(socketIndex);
  if (baseOk && affixOk && check.ok) return { ...check, socketsOk: true, socketsVia: 'affix' };

  // 소켓 접두사로 안 되면(자리 부족·레벨·등급) 라르주크로: 소켓 없이 나머지 조건만 성립하면 됨
  const want = rule.sockets.min ?? 0;
  if (baseOk && (query.quality === 'normal' || query.quality === 'superior')) {
    // 노멀 계열: 소켓 달린 채로 드랍(1~상한) 또는 라르주크(상한) → 상한 안이면 어떤 개수든 가능
    const rest = checkConditions(possible, rule.wanted);
    return rest.ok ? { ...rest, socketsOk: true, socketsVia: 'normal' } : { ...rest, socketsOk: true };
  }
  if (baseOk && want <= larzukSockets(query.quality, baseMax)) {
    const rest = checkConditions(possible, rule.wanted, craft?.fixed);
    if (rest.ok) return { ...rest, socketsOk: true, socketsVia: 'larzuk' };
    return { ...rest, socketsOk: true };
  }
  const socketsOk = baseOk && affixOk;
  return {
    ...check,
    ok: check.ok && socketsOk,
    unmet: check.unmet.filter((i) => i !== socketIndex),
    socketsOk,
  };
}

export function checkRule(catalog: Catalog, rule: Rule, query: PossibleAffixQuery): RuleCheck {
  return checkRuleWith(catalog, possibleAffixes(catalog, query), rule, query);
}
