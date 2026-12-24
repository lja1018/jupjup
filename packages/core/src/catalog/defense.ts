import type { AffixModRecord, ItemBaseRecord, RunewordRecord, UniqueItemRecord } from '@jupjup/data';
import type { Catalog } from './catalog';
import { flattenStats, perLevelValue, resolveMod, type StatRange } from './properties';
import { squash } from '../i18n/text';
import { parseKeywords } from './quick';
import { isRunewordName, runewordMisfit, searchRunewords, startsRunewordName } from './runewords';
import { baseCanBeEthereal } from './satisfy';
import { searchItems } from './type-labels';
import { searchUniques } from './unique-search';
import { uniqueStats } from './uniques';

/**
 * 방어력 계산기: 룬워드 방어력과, 세트·유니크(uniqueDefense)에서 볼 수 있는 경우(에테·업글).
 * 표시 방어력에 들어가는 것은 방상(ac%)과 추가 방어(ac)뿐 — 원거리 방어(ac-miss)와 레벨당 방어는 더하지 않는다.
 */
export interface MinMax {
  min: number;
  max: number;
}

const sumStat = (stats: StatRange[], stat: string): MinMax =>
  stats.filter((s) => s.stat === stat).reduce((a, s) => ({ min: a.min + s.min, max: a.max + s.max }), { min: 0, max: 0 });

/** 레벨당 방어력 (폭풍막이 3.75). 없으면 undefined */
export function defensePerLevel(catalog: Catalog, stats: StatRange[]): number | undefined {
  const { max } = sumStat(stats, 'item_armor_perlevel');
  return max ? perLevelValue(catalog, 'item_armor_perlevel', max) : undefined;
}

/** 옵션 자체가 에테리얼이라 늘 에테리얼인 유니크 (무형의 날붙이 …) */
export const uniqueAlwaysEthereal = (item: UniqueItemRecord) => item.mods.some((m) => m.property === 'ethereal');

/** 에테리얼로 나올 수 있는 세트·유니크인가: 세트와 파괴 불가 옵션이 있는 것(폭풍막이 …)은 안 나온다 */
export function uniqueCanBeEthereal(catalog: Catalog, item: UniqueItemRecord): boolean {
  if (uniqueAlwaysEthereal(item)) return true;
  const base = catalog.base(item.baseCode);
  return item.kind === 'unique' && !!base && baseCanBeEthereal(base) && !uniqueStats(catalog, item).some((s) => s.stat === 'item_indesctructible');
}

/** 이 룬워드를 만들 수 있는 방어구 베이스 (종류 + 소켓 수). 무기에만 들어가면 빈 배열. 방어력 높은 순 */
export function runewordArmorBases(catalog: Catalog, rw: RunewordRecord): ItemBaseRecord[] {
  return catalog.data.bases
    .filter((b) => b.armor && b.spawnable && !b.quest && !runewordMisfit(catalog, rw, b))
    .sort((a, b) => b.armor!.maxAc - a.armor!.maxAc);
}

/** 룬워드를 만들 수 있는 방어구 베이스를 이름·은어·초성·종류로 찾기 (감정과 같은 검색). 종류가 맞으면 하위 종류까지 ("방패" → 일반·팔라딘 방패 …) */
export function searchRunewordArmorBases(catalog: Catalog, rw: RunewordRecord, query: string): ItemBaseRecord[] {
  const found = searchItems(catalog, query, Infinity);
  const bases = new Set(found.flatMap((x) => (x.kind === 'base' ? [x.code] : [])));
  const types = found.flatMap((x) => (x.kind === 'type' ? [x.code] : []));
  return runewordArmorBases(catalog, rw).filter((b) => bases.has(b.code) || types.some((t) => catalog.baseTypes(b).has(t)));
}

export interface RunewordArmorMatch {
  runeword: RunewordRecord;
  base: ItemBaseRecord;
  /** "에테" 라고 썼는지 */
  ethereal: boolean;
}

/**
 * 룬워드 + 베이스를 한 번에 ("인내 세크", "수수 아칸", "에테 인내 세크"). 띄어 쓴 것만 보고,
 * 앞쪽은 룬워드 이름·약어와 같거나 이름의 앞부분(두 글자부터)이어야 한다. 뒤쪽은 베이스 이름·약어·초성·종류.
 * 검색어 전체가 베이스나 세트·유니크 이름이면 조합으로 보지 않는다 ("드림 스피리트" ≠ 꿈 + 스피리트).
 */
export function searchRunewordArmor(catalog: Catalog, input: string): RunewordArmorMatch[] {
  const { text, quality, ethereal } = parseKeywords(input);
  if (quality && quality !== 'normal') return []; // 유니크 등은 룬워드가 아니고, 상급은 방상 % 를 골라야 한다
  const whole = squash(text);
  if (catalog.data.bases.some((b) => squash(b.name.ko) === whole || squash(b.name.en) === whole) || searchUniques(catalog, text, undefined, { exactOnly: true }).length) return [];
  const words = text.split(' ');
  for (let i = words.length - 1; i > 0; i--) {
    const name = words.slice(0, i).join(' ');
    const found = searchRunewords(catalog, name)
      .filter((r) => startsRunewordName(r, name) || isRunewordName(r, name))
      .flatMap((runeword) => searchRunewordArmorBases(catalog, runeword, words.slice(i).join(' ')).map((base) => ({ runeword, base, ethereal: ethereal && baseCanBeEthereal(base) })));
    if (found.length) return found;
  }
  return [];
}

const etherealDefense = (v: number, ethereal?: boolean) => (ethereal ? Math.floor(v * 1.5) : v);

/** 옵션 없는 베이스 자체의 방어력 범위 (에테면 × 1.5 내림). 방어구가 아니면 undefined */
export function baseDefenseRange(base: ItemBaseRecord, ethereal = false): MinMax | undefined {
  return base.armor && { min: etherealDefense(base.armor.minAc, ethereal), max: etherealDefense(base.armor.maxAc, ethereal) };
}

/** 상급 방상 굴림 범위 (QualityItems.txt: 5~15) */
export function superiorDefenseRange(catalog: Catalog): MinMax {
  const mods = catalog.data.affixes.filter((a) => a.kind === 'superior').flatMap((a) => a.mods.filter((m) => m.property === 'ac%'));
  return { min: Math.min(...mods.map((m) => m.min)), max: Math.max(...mods.map((m) => m.max)) };
}

export interface RunewordDefenseOptions {
  ethereal?: boolean;
  /** 상급 방상 %. 있으면 베이스 방어력은 최대 + 1 고정 (baseDefense 무시) */
  superior?: number;
  /** 게임에 보이는 베이스 방어력 (에테면 ×1.5 가 이미 들어간 값). 없으면 최대치 */
  baseDefense?: number;
}

export interface RunewordDefense extends MinMax {
  /** 계산에 쓴 베이스 방어력 (에테 반영) */
  base: number;
  /** 게임에 보이는 베이스 방어력 범위 (에테 반영). 상급 방상이면 고정 값 하나 */
  baseRange: MinMax;
  percent: { runeword: MinMax; runes: MinMax; superior: number };
  flat: { runeword: MinMax; runes: MinMax };
  perLevel?: number;
}

/**
 * 룬워드 방어력 = 베이스 방어력 × (100 + 룬워드 방상 + 룬 방상 + 상급 방상) / 100 (내림) + 추가 방어 (룬 포함).
 * 베이스 방어력: 보통은 굴린 값 그대로(룬워드 방상이 붙어도 유지), 상급 방상이면 최대 + 1 고정. 에테는 먼저 × 1.5 (내림).
 * 에테 순서·내림·+1 은 uniqueDefense 와 같은 사용자 확인 식, 굴림 유지·방상 합산은 TODO.md 검증 항목.
 */
export function runewordDefense(catalog: Catalog, rw: RunewordRecord, base: ItemBaseRecord, opts: RunewordDefenseOptions = {}): RunewordDefense | undefined {
  const rolled = baseDefenseRange(base, opts.ethereal);
  if (!base.armor || !rolled) return undefined;
  const statsOf = (mods: AffixModRecord[]) => flattenStats(mods.map((m) => resolveMod(catalog, m)));
  const shield = catalog.baseTypes(base).has('shld');
  const word = statsOf(rw.mods);
  const runes = statsOf(
    rw.runes.flatMap((code) => {
      const rune = catalog.data.runes?.find((r) => r.code === code);
      return (shield ? rune?.shieldMods : rune?.armorMods) ?? [];
    }),
  );
  const superior = opts.superior ?? 0;
  const fixed = etherealDefense(base.armor.maxAc + 1, opts.ethereal);
  const baseRange = superior ? { min: fixed, max: fixed } : rolled;
  const value = superior ? baseRange.max : (opts.baseDefense ?? baseRange.max);
  const percent = { runeword: sumStat(word, 'item_armor_percent'), runes: sumStat(runes, 'item_armor_percent'), superior };
  const flat = { runeword: sumStat(word, 'armorclass'), runes: sumStat(runes, 'armorclass') };
  const total = (end: 'min' | 'max') =>
    Math.floor((value * (100 + percent.runeword[end] + percent.runes[end] + superior)) / 100) + flat.runeword[end] + flat.runes[end];
  const perLevel = defensePerLevel(catalog, [...word, ...runes]);
  return { min: total('min'), max: total('max'), base: value, baseRange, percent, flat, ...(perLevel !== undefined ? { perLevel } : {}) };
}
