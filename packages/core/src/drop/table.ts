import type { ItemBaseRecord, RatioRecord, TreasureClassRecord, UniqueItemRecord } from '@jupjup/data';
import type { Catalog } from '../catalog/catalog';

/**
 * 드롭 규칙: 확률 계산(odds.ts)과 굴리기(roll.ts)가 함께 쓰는 부분.
 *
 * 게임 데이터 파일에 없는 규칙의 근거 = D2MOO (1.10f 게임 코드를 복원한 공개 저장소, https://github.com/ThePhrozenKeep/D2MOO)
 * - 뽑기·NoDrop·등급 판정: D2Game/src/ITEMS/Items.cpp D2GAME_DropTC_6FC51360
 * - 자동 드롭 표: D2Common/src/DataTbls/MonsterTbls.cpp DATATBLS_CreateItemTypeTreasureClasses
 * - 유니크·세트 고르기와 없을 때: D2Game/src/ITEMS/ItemMode.cpp ITEMMODE_AssignItemQualityAndProperties, ItemsMagic.cpp ITEMS_RollSetItem
 */

export type Difficulty = 0 | 1 | 2;

export interface DropQuery {
  /** DropMonsterRecord.id */
  monster: string;
  difficulty: Difficulty;
  /** 첫 처치(퀘스트) 드롭 */
  quest?: boolean;
  /** 매직 아이템 발견 확률 % */
  magicFind: number;
  /** 게임 인원 (나 포함, 1~8) = /players */
  players: number;
  /** 그중 같은 파티이고 근처에 있는 사람 (나 제외) */
  partyNearby?: number;
}

/** 한 번에 떨어지는 최대 개수 */
export const MAX_DROPS = 6;
export const MAX_PLAYERS = 8;

export type DropKind = 'unique' | 'set' | 'rune' | 'material' | 'rare' | 'magic' | 'gem' | 'normal' | 'junk';

export interface DropOutcome {
  /** 같은 이름(무지개 단면 8행)은 하나로 */
  key: string;
  kind: DropKind;
  /** unique·set */
  item?: UniqueItemRecord;
  /** rune·material */
  base?: ItemBaseRecord;
}

/** 등급 보정 (0~1024). 위 표와 아래 표 중 큰 값이 이어진다 */
export interface QualityBonus {
  unique: number;
  set: number;
  rare: number;
  magic: number;
}
export const NO_BONUS: QualityBonus = { unique: 0, set: 0, rare: 0, magic: 0 };
export const mergeBonus = (a: QualityBonus, b: TreasureClassRecord['quality']): QualityBonus =>
  b ? { unique: Math.max(a.unique, b.unique), set: Math.max(a.set, b.set), rare: Math.max(a.rare, b.rare), magic: Math.max(a.magic, b.magic) } : a;

/** 드롭 표의 한 칸이 가리키는 것. auto = 베이스 중 하나 (비중) */
export type DropNode = { type: 'table'; table: TreasureClassRecord; total: number } | { type: 'auto'; entries: [ItemBaseRecord, number][]; total: number } | { type: 'base'; base: ItemBaseRecord };

const sum = (items: [unknown, number][]) => items.reduce((n, [, w]) => n + w, 0);
const nodeCache = new WeakMap<Catalog, Map<string, DropNode | undefined>>();

export function dropNode(catalog: Catalog, code: string): DropNode | undefined {
  let cache = nodeCache.get(catalog);
  if (!cache) nodeCache.set(catalog, (cache = new Map()));
  if (!cache.has(code)) cache.set(code, findNode(catalog, code));
  return cache.get(code);
}

function findNode(catalog: Catalog, code: string): DropNode | undefined {
  const base = catalog.base(code);
  if (base) return { type: 'base', base };
  const table = catalog.data.drops?.treasureClasses[code];
  if (table) return { type: 'table', table, total: sum(table.items) };
  // 자동 드롭 표: "armo60" = 갑옷류 중 qlvl 58~60
  const [, type, digits] = /^(.*?)(\d+)$/.exec(code) ?? [];
  if (!type || !catalog.itemType(type)?.treasureClass) return undefined;
  const level = Number(digits);
  const entries = catalog.data.bases.flatMap((b): [ItemBaseRecord, number][] => {
    if (b.quest || !b.spawnable || b.level <= level - 3 || b.level > level) return [];
    const types = catalog.baseTypes(b);
    // 투척 물약은 무기로 치지 않는다
    return types.has(type) && !types.has('tpot') ? [[b, Math.max(1, catalog.itemType(b.type)?.rarity ?? 1)]] : [];
  });
  return { type: 'auto', entries, total: sum(entries) };
}

/** 인원이 NoDrop 에 주는 효과: 나와 근처 파티원은 1명, 나머지는 2명에 1명 (버림) */
export function effectivePlayers(q: Pick<DropQuery, 'players' | 'partyNearby'>): number {
  const players = Math.min(Math.max(q.players, 1), MAX_PLAYERS);
  const near = 1 + Math.min(Math.max(q.partyNearby ?? 0, 0), players - 1);
  return near + Math.floor((players - near) / 2);
}

/** 인원을 반영한 NoDrop 비중. total = 나머지 칸의 비중 합 */
export function noDropWeight(noDrop: number, total: number, effective: number): number {
  if (noDrop <= 0 || effective <= 1) return Math.max(noDrop, 0);
  const none = (noDrop / (noDrop + total)) ** effective;
  return Math.trunc((total / (1 - none)) * none);
}

/** 매찬 효율 감소 상수. 매직은 감소가 없다. 10% 까지는 그대로 */
const MF_FACTOR = { unique: 250, set: 500, rare: 600, magic: 0 } as const;

function chance(r: RatioRecord, levelDiff: number, magicFind: number, factor: number, bonus: number): number {
  const base = r.base - Math.trunc(levelDiff / r.divisor);
  const mf = magicFind > 10 && factor ? Math.trunc((magicFind * factor) / (magicFind + factor)) : magicFind;
  const value = Math.max(Math.trunc((12800 * base) / (100 + mf)), r.min);
  const final = value - Math.trunc((value * bonus) / 1024);
  return final <= 128 ? 1 : 128 / final;
}

export interface QualityRolls {
  unique: number;
  set: number;
  rare: number;
  magic: number;
}

/** 등급마다의 판정 성공률. 유니크 → 세트 → 레어 → 매직 순서로 판정하고, 앞이 실패해야 다음으로 간다 */
export function qualityRolls(catalog: Catalog, base: ItemBaseRecord, itemLevel: number, magicFind: number, bonus: QualityBonus): QualityRolls {
  const type = catalog.itemType(base.type);
  const exceptional = base.tier === 'exceptional' || base.tier === 'elite';
  const ratio = catalog.data.drops?.itemRatio.find((r) => r.exceptional === exceptional && r.classSpecific === !!type?.classCode);
  if (!ratio) return { unique: 0, set: 0, rare: 0, magic: 0 };
  const of = (q: keyof QualityRolls) => chance(ratio[q], itemLevel - base.level, magicFind, MF_FACTOR[q], bonus[q]);
  return { unique: of('unique'), set: of('set'), rare: type?.canBeRare ? of('rare') : 0, magic: type?.alwaysMagic ? 1 : of('magic') };
}

/**
 * 젖소 왕의 가죽 세트는 지옥 젖소만 떨어뜨린다 (ITEMS_RollSetItem 의 세트 29). D2R 에서는 젖소 왕이 지옥 젖소와 다른 행으로 나뉘었지만
 * 젖소 왕도 떨어뜨린다 (maxroll.gg/d2/resources/the-secret-cow-level, purediablo.com/d2wiki/Cow_Kings_Leathers)
 */
const COW_SET = "Cow King's Leathers";
const COW_KING = 'The Cow King';

/** 이 베이스가 유니크·세트 판정에 성공했을 때의 후보 (비중) */
export function fixedCandidates(catalog: Catalog, base: ItemBaseRecord, kind: 'unique' | 'set', { itemLevel, monster, difficulty }: DropSource): { items: [UniqueItemRecord, number][]; total: number } {
  const items = (fixedByBase(catalog).get(`${kind}:${base.code}`) ?? []).flatMap((u): [UniqueItemRecord, number][] =>
    u.level <= itemLevel && (!u.hellOnly || difficulty === 2) && (u.setKey !== COW_SET || monster === COW_KING) ? [[u, Math.max(1, u.rarity)]] : [],
  );
  return { items, total: sum(items) };
}

const fixedCache = new WeakMap<Catalog, Map<string, UniqueItemRecord[]>>();
function fixedByBase(catalog: Catalog): Map<string, UniqueItemRecord[]> {
  let map = fixedCache.get(catalog);
  if (!map) {
    map = new Map();
    for (const u of catalog.data.uniques ?? []) {
      if (!u.spawnable) continue;
      const key = `${u.kind}:${u.baseCode}`;
      map.set(key, [...(map.get(key) ?? []), u]);
    }
    fixedCache.set(catalog, map);
  }
  return map;
}

export const fixedOutcome = (u: UniqueItemRecord): DropOutcome => ({ key: `${u.kind}:${u.key}`, kind: u.kind, item: u });
export const plainOutcome = (kind: DropKind): DropOutcome => ({ key: kind, kind });

/** 등급 판정이 없는 것 (룬·재료·보석·물약·골드 …). 장비·장신구·부적·주얼이면 undefined */
export function ungradedOutcome(catalog: Catalog, base: ItemBaseRecord): DropOutcome | undefined {
  const types = catalog.baseTypes(base);
  if (types.has('rune')) return { key: `rune:${base.code}`, kind: 'rune', base };
  if (types.has('ques')) return { key: `material:${base.code}`, kind: 'material', base };
  if (types.has('gem')) return plainOutcome('gem');
  return catalog.itemType(base.type)?.alwaysNormal ? plainOutcome('junk') : undefined;
}

/** 유니크로 정해졌지만 맞는 유니크가 없으면 레어, 레어가 안 되는 종류(부적)면 매직 */
export const failedUnique = (catalog: Catalog, base: ItemBaseRecord): DropKind => (catalog.itemType(base.type)?.canBeRare ? 'rare' : 'magic');

export interface DropSource {
  monster: string;
  difficulty: Difficulty;
  table: string;
  itemLevel: number;
}

export function dropSource(catalog: Catalog, q: DropQuery): DropSource | undefined {
  const m = catalog.data.drops?.monsters.find((x) => x.id === q.monster);
  if (!m) return undefined;
  const tables = q.quest && m.questTreasureClasses ? m.questTreasureClasses : m.treasureClasses;
  return { monster: m.id, difficulty: q.difficulty, table: tables[q.difficulty], itemLevel: m.levels[q.difficulty] };
}
