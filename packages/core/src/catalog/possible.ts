import type { AffixRecord, ItemBaseRecord, SkillRecord } from '@jupjup/data';
import type { Catalog } from './catalog';
import { craftOptionsFor, type CraftOption } from './crafts';
import { affixLevel, affixLevelFits, itemLevelRange, MAX_LEVEL } from './item-level';
import { resolveMod, type ResolvedMod } from './properties';

/** 접사가 붙는 등급 */
/** normal = 노멀·상급 (접두/접미 없음, 오토 모드·스태프 모드만) */
export type AffixQuality = 'magic' | 'rare' | 'crafted' | 'normal' | 'superior';
/** 감정 입력 등급: 접사 등급 + 고정 옵션 등급(세트/유니크 — 접사 없음, catalog/uniques.ts) */
export type ItemQuality = AffixQuality | 'set' | 'unique';

export interface PossibleAffixQuery {
  /** 베이스 코드 (예: cm1, ci3). 있으면 ilvl 계산까지 한다 */
  baseCode?: string;
  /** 베이스 없이 타입만 (예: jewl, circ). baseCode 가 있으면 무시 */
  typeCode?: string;
  quality: ItemQuality;
  /** 아이템 레벨을 알면 그 ilvl 에서 실제로 가능한 것만 (baseCode 필요) */
  itemLevel?: number;
  /** spawnable=0 (드랍되지 않는) 접사도 포함 */
  includeUnspawnable?: boolean;
}

export interface PossibleAffix {
  affix: AffixRecord;
  mods: ResolvedMod[];
  /** 베이스를 알 때: 이 접사가 붙을 수 있는 ilvl 범위 */
  itemLevel?: { min: number; max: number };
}

/**
 * 스태프 모드: 클래스 무기(완드, 오브, 단검 등 ItemTypes StaffMods 가 있는 타입)에 접사와 별개로 붙는
 * "클래스 스킬 하나 +1~3" 옵션 (stat item_singleskill, param = 스킬 ID). 최대 3개, 같은 스킬 중복 없음.
 * 생성 규칙은 게임 코드에 있고 데이터 파일에 없다. 커뮤니티의 ilvl→스킬 단계 규칙은
 * 실제 거래 아이템과 맞지 않아 넣지 않았다 (TODO.md) → 클래스 스킬 전체를 후보로 본다.
 */
export interface StaffModsInfo {
  classCode: string;
  stat: 'item_singleskill';
  skills: SkillRecord[];
  level: { min: 1; max: 3 };
  maxCount: 3;
}

export function staffModsFor(catalog: Catalog, types: Iterable<string>): StaffModsInfo | undefined {
  // 상위 타입 것은 물려받지 않는다: 자기 타입(베이스의 type/type2)에 StaffMods 가 있을 때만.
  // 예: 투척 단검(tkni)은 단검(knif)의 하위지만 워록 스킬이 붙지 않는 것으로 봄 (사용자 판단 2026-12-11) — TODO.md
  for (const t of types) {
    const cls = catalog.itemType(t)?.staffMods;
    if (cls) {
      return { classCode: cls, stat: 'item_singleskill', skills: catalog.classSkills(cls), level: { min: 1, max: 3 }, maxCount: 3 };
    }
  }
  return undefined;
}

export interface AffixLimits {
  prefix: number;
  suffix: number;
  total: number;
}

export interface PossibleAffixesResult {
  /** 조회에 쓴 타입 (상위 포함) */
  types: string[];
  prefixes: PossibleAffix[];
  suffixes: PossibleAffix[];
  /** 오토 모드 후보 (베이스의 auto prefix 그룹, 이 중 하나. 접두·접미 개수와 별개) */
  autoMods: PossibleAffix[];
  /** 상급(superior) 품질 옵션 후보 (QualityItems.txt, 이 중 하나. 상급일 때만) */
  superiorMods: PossibleAffix[];
  limits: AffixLimits;
  /** itemLevel + baseCode 가 있을 때 계산된 접사 레벨 */
  affixLevel?: number;
  /** 접사와 별개로 붙는 클래스 스킬 옵션 (해당 타입만) */
  staffMods?: StaffModsInfo;
  /** 크래프트: 이 아이템으로 만들 수 있는 종류별 고정 옵션 (이 중 하나). 레시피 데이터가 없으면 undefined */
  crafts?: CraftOption[];
  /** 결과가 비었거나 일부 조건을 못 쓴 이유 */
  notes: string[];
}

/**
 * 등급별 접사 개수 상한 (게임 데이터 파일에 없는 규칙).
 * 근거: classic.battle.net magic/jewels/crafteditems 페이지 — 매직은 접두·접미 각 1,
 * 레어는 2~6개에 접두·접미 각 최대 3, 레어 주얼은 최대 4, 크래프트는 랜덤 1~4개.
 */
export function affixLimits(quality: ItemQuality, types: Set<string>): AffixLimits {
  if (quality === 'normal' || quality === 'superior' || quality === 'set' || quality === 'unique') return { prefix: 0, suffix: 0, total: 0 };
  if (quality === 'magic') return { prefix: 1, suffix: 1, total: 2 };
  if (quality === 'crafted') return { prefix: 3, suffix: 3, total: 4 };
  if (types.has('jewl')) return { prefix: 3, suffix: 3, total: 4 };
  return { prefix: 3, suffix: 3, total: 6 };
}

/**
 * 같은 접사, 또는 같은 group 의 접사는 한 아이템에 같이 붙지 않는다.
 * 데이터 가이드: "Items cannot spawn with more than 1 item affix with the same group number."
 * (3.4.95032 기준 접두/접미가 group 번호를 공유하는 경우는 없음)
 */
export function affixesConflict(a: AffixRecord, b: AffixRecord): boolean {
  return a.id === b.id || a.group === b.group;
}

/**
 * 크래프트 결과물의 아이템 레벨 (classic.battle.net crafteditems):
 * ⌊clvl/2⌋ + ⌊재료 ilvl/2⌋, 99 상한, qlvl 보다 낮으면 qlvl.
 * 결과를 affixLevel() 에 넣으면 크래프트 alvl.
 */
export function craftedItemLevel(characterLevel: number, inputItemLevel: number, qlvl: number): number {
  const ilvl = Math.min(Math.floor(characterLevel / 2) + Math.floor(inputItemLevel / 2), MAX_LEVEL);
  return Math.max(ilvl, qlvl);
}

/** 크래프트의 랜덤 접사 개수 확률 (ilvl → {개수: 확률}) */
export function craftedAffixCountChances(itemLevel: number): Record<1 | 2 | 3 | 4, number> {
  if (itemLevel <= 30) return { 1: 0.4, 2: 0.2, 3: 0.2, 4: 0.2 };
  if (itemLevel <= 50) return { 1: 0, 2: 0.6, 3: 0.2, 4: 0.2 };
  if (itemLevel <= 70) return { 1: 0, 2: 0, 3: 0.8, 4: 0.2 };
  return { 1: 0, 2: 0, 3: 0, 4: 1 };
}

export function possibleAffixes(catalog: Catalog, query: PossibleAffixQuery): PossibleAffixesResult {
  const notes: string[] = [];
  let base: ItemBaseRecord | undefined;
  let types: Set<string>;

  if (query.baseCode !== undefined) {
    base = catalog.base(query.baseCode);
    if (!base) return empty(query, new Set(), [`베이스 "${query.baseCode}" 없음`]);
    types = catalog.baseTypes(base);
  } else if (query.typeCode !== undefined) {
    types = new Set(catalog.typeChain(query.typeCode));
    if (types.size === 0) return empty(query, types, [`타입 "${query.typeCode}" 없음`]);
  } else {
    return empty(query, new Set(), ['baseCode 또는 typeCode 가 필요함']);
  }

  // 기본 타입(type, 없으면 typeCode)의 등급 플래그
  const primary = catalog.itemType(base ? base.type : query.typeCode!);
  if (primary?.alwaysNormal) return empty(query, types, ['항상 노멀로만 나오는 타입']);
  if (query.quality === 'set' || query.quality === 'unique') return empty(query, types, ['세트/유니크는 접사 없이 고정 옵션']);
  if ((query.quality === 'rare' || query.quality === 'crafted') && primary && !primary.canBeRare) {
    return empty(query, types, ['이 타입은 레어/크래프트로 나오지 않음']);
  }

  const crafts = query.quality === 'crafted' ? craftOptionsFor(catalog, query) : undefined;
  if (crafts?.length === 0) return empty(query, types, ['이 아이템으로 만드는 크래프트 레시피가 없음']);

  const itemClass = [...types].map((t) => catalog.itemType(t)?.classCode).find((c) => c !== undefined);

  let alvl: number | undefined;
  if (query.itemLevel !== undefined) {
    if (base) alvl = affixLevel(query.itemLevel, base);
    else notes.push('베이스를 모르면 아이템 레벨 조건은 적용하지 않음');
  }

  // 오토 모드 그룹: 베이스면 그 베이스의 것, 타입만이면 그 타입 베이스들의 것 전부
  const autoGroups = new Set<number>();
  if (base) {
    if (base.autoPrefix) autoGroups.add(base.autoPrefix);
  } else {
    for (const b of catalog.data.bases) {
      if (b.autoPrefix && b.spawnable && catalog.typeChain(b.type).includes(query.typeCode!)) autoGroups.add(b.autoPrefix);
    }
  }

  const prefixes: PossibleAffix[] = [];
  const suffixes: PossibleAffix[] = [];
  const autoMods: PossibleAffix[] = [];
  const superiorMods: PossibleAffix[] = [];
  for (const affix of catalog.data.affixes) {
    if (affix.kind === 'superior') {
      if (query.quality !== 'superior' || !affix.includeTypes.some((t) => types.has(t))) continue;
      superiorMods.push({ affix, mods: affix.mods.map((m) => resolveMod(catalog, m)) });
      continue;
    }
    if (affix.kind === 'auto' && !autoGroups.has(affix.group)) continue;
    if (!query.includeUnspawnable && !affix.spawnable) continue;
    // frequency 0 = 무작위 접사로 뽑히지 않음 (클래식 v0 접사 등: 안정성의 패힛 20, 단순성의 리콰 -40 …)
    if (!query.includeUnspawnable && (affix.kind === 'prefix' || affix.kind === 'suffix') && affix.frequency === 0) continue;
    if ((query.quality === 'normal' || query.quality === 'superior') && affix.kind !== 'auto') continue;
    if ((query.quality === 'rare' || query.quality === 'crafted') && !affix.rare) continue;
    if (!affix.includeTypes.some((t) => types.has(t))) continue;
    if (affix.excludeTypes.some((t) => types.has(t))) continue;
    // 클래스 전용 아이템(예: 오브=소서리스)에는 같은 클래스의 classspecific 접사만.
    // 클래스 아이템이 아니면 제한 없음 (예: 소서리스 스킬 접사가 목걸이·써클릿에 붙음)
    if (affix.classSpecific && itemClass && affix.classSpecific !== itemClass) continue;
    // alvl 상한 99 — 이보다 높은 접사는 어떤 베이스에서도 일반 드랍 불가
    if (affix.level > MAX_LEVEL) continue;

    const entry: PossibleAffix = { affix, mods: affix.mods.map((m) => resolveMod(catalog, m)) };
    if (base) {
      const range = itemLevelRange(base, affix);
      if (!range) continue;
      entry.itemLevel = range;
    }
    if (alvl !== undefined && !affixLevelFits(alvl, affix)) continue;
    (affix.kind === 'prefix' ? prefixes : affix.kind === 'suffix' ? suffixes : autoMods).push(entry);
  }

  const result: PossibleAffixesResult = {
    types: [...types],
    prefixes,
    suffixes,
    autoMods,
    superiorMods,
    limits: affixLimits(query.quality, types),
    notes,
  };
  if (crafts) result.crafts = crafts;
  if (alvl !== undefined) result.affixLevel = alvl;
  const staff = staffModsFor(catalog, base ? [base.type, base.type2 ?? ''] : [query.typeCode!]);
  if (staff) result.staffMods = staff;
  return result;
}

function empty(query: PossibleAffixQuery, types: Set<string>, notes: string[]): PossibleAffixesResult {
  return {
    types: [...types],
    prefixes: [],
    suffixes: [],
    autoMods: [],
    superiorMods: [],
    limits: affixLimits(query.quality, types),
    notes,
  };
}
