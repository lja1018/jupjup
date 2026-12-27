import type { Dataset, SetRecord, StringsRecord } from './schema.ts';
import { buildStringTable, DROP_STRING_FILES, parseStringFile, STRING_FILES } from './strings.ts';
import { transformAffixes } from './transform/affixes.ts';
import { transformBases } from './transform/bases.ts';
import { transformCrafts } from './transform/crafts.ts';
import { transformDrops } from './transform/drops.ts';
import { transformGamble } from './transform/gamble.ts';
import { createContext } from './transform/context.ts';
import { transformQualityItems } from './transform/quality-items.ts';
import { transformSets, transformUniqueItems } from './transform/uniques.ts';
import { transformRunes } from './transform/runes.ts';
import { transformRunewords } from './transform/runewords.ts';
import { transformItemImages, type RawItemImages } from './transform/item-images.ts';
import { transformItemTypes } from './transform/item-types.ts';
import { deriveSkillTabs, transformItemSkills, transformSkills } from './transform/skills.ts';
import { transformSunderCharms } from './transform/sunder-charms.ts';
import { transformProperties, transformPropertyGroups, transformStats } from './transform/stats.ts';
import { parseTsv } from './tsv.ts';

/** 필요한 excel 파일 (소문자 basename, 확장자 제외) */
export const EXCEL_FILES = [
  'itemtypes',
  'weapons',
  'armor',
  'misc',
  'magicprefix',
  'magicsuffix',
  'itemstatcost',
  'properties',
] as const;

/** 있으면 읽는 excel 파일 (패치에 따라 없을 수 있음) */
export const OPTIONAL_EXCEL_FILES = ['propertygroups', 'skills', 'skilldesc', 'automagic', 'uniqueitems', 'setitems', 'sets', 'qualityitems', 'runes', 'gems', 'cubemain', 'gamble', 'difficultylevels', 'treasureclassex', 'itemratio', 'monstats', 'superuniques', 'levels'] as const;

export type ExcelFileName = (typeof EXCEL_FILES)[number] | (typeof OPTIONAL_EXCEL_FILES)[number];

export interface RawInput {
  patch: string;
  /** 소문자 basename → txt 내용 */
  excel: Partial<Record<ExcelFileName, string>>;
  /** basename → json 내용 (STRING_FILES·DROP_STRING_FILES 중 존재하는 것) */
  strings: Partial<Record<string, string>>;
  /** 아이템 그림 (hd/, layouts/). 없으면 그림 연결 없이 만든다 */
  images?: RawItemImages;
}

const setMods = (s: SetRecord) => [...s.partial.flatMap((b) => b.mods), ...s.full];

export class MissingSourceError extends Error {
  readonly missing: string[];
  constructor(missing: string[]) {
    super(`원본 파일 없음: ${missing.join(', ')}`);
    this.missing = missing;
  }
}

/** 원본 텍스트 → Dataset. 파일 시스템에 의존하지 않는다 (테스트/다른 환경 재사용) */
export function buildDataset(input: RawInput): Dataset {
  const missing: string[] = [];
  for (const f of EXCEL_FILES) if (input.excel[f] === undefined) missing.push(`excel/${f}.txt`);
  if (missing.length > 0) throw new MissingSourceError(missing);

  const stringFiles = STRING_FILES.filter((f) => input.strings[f] !== undefined);
  const strings = buildStringTable(
    stringFiles.map((name) => ({ name, entries: parseStringFile(input.strings[name]!) })),
  );
  const ctx = createContext(strings);
  for (const f of STRING_FILES) {
    if (!stringFiles.includes(f)) ctx.warn(`strings/${f}.json 없음 — 해당 이름은 영문으로 대체됨`);
  }

  const t = (f: ExcelFileName) => parseTsv(input.excel[f]!);

  const itemTypes = transformItemTypes(t('itemtypes'), ctx);
  const bases = [
    ...transformBases(t('weapons'), 'weapon', ctx),
    ...transformBases(t('armor'), 'armor', ctx),
    ...transformBases(t('misc'), 'misc', ctx),
  ];
  const affixes = [
    ...transformAffixes(t('magicprefix'), 'prefix', ctx),
    ...transformAffixes(t('magicsuffix'), 'suffix', ctx),
    ...(input.excel.automagic === undefined ? [] : transformAffixes(t('automagic'), 'auto', ctx)),
    ...(input.excel.qualityitems === undefined ? [] : transformQualityItems(t('qualityitems'))),
  ];
  const properties = transformProperties(t('properties'));
  const propertyGroups =
    input.excel.propertygroups === undefined ? [] : transformPropertyGroups(t('propertygroups'));
  const stats = transformStats(t('itemstatcost'), ctx);
  const skills =
    input.excel.skills !== undefined && input.excel.skilldesc !== undefined
      ? transformSkills(t('skills'), t('skilldesc'), ctx)
      : [];
  const skillTabs = deriveSkillTabs(skills, ctx);
  const uniques = [
    ...(input.excel.uniqueitems === undefined ? [] : transformUniqueItems(t('uniqueitems'), 'unique', ctx)),
    ...(input.excel.setitems === undefined ? [] : transformUniqueItems(t('setitems'), 'set', ctx)),
  ];

  const sets = input.excel.sets === undefined ? [] : transformSets(t('sets'));

  const runewords = input.excel.runes === undefined ? [] : transformRunewords(t('runes'), ctx);
  const runes = input.excel.gems === undefined ? [] : transformRunes(t('gems'));

  const crafts = input.excel.cubemain === undefined ? [] : transformCrafts(t('cubemain'));
  const sunderCharms = input.excel.cubemain === undefined ? [] : transformSunderCharms(t('cubemain'), uniques);
  const gamble = transformGamble(
    input.excel.gamble === undefined ? undefined : t('gamble'),
    input.excel.difficultylevels === undefined ? undefined : t('difficultylevels'),
  );
  const itemSkills =
    input.excel.skills !== undefined && input.excel.skilldesc !== undefined
      ? transformItemSkills(
          t('skills'),
          t('skilldesc'),
          skills,
          properties,
          [...affixes, ...uniques, ...runewords, ...crafts].flatMap((x) => [
            ...x.mods,
            ...('setBonus' in x ? (x.setBonus ?? []).flatMap((b) => b.mods) : []),
          ]).concat(sets.flatMap(setMods)),
          ctx,
        )
      : [];

  const { treasureclassex, itemratio, monstats, superuniques, levels } = input.excel;
  const hasDrops = [treasureclassex, itemratio, monstats, superuniques, levels].every((x) => x !== undefined);
  const dropStrings = DROP_STRING_FILES.filter((f) => input.strings[f] !== undefined);
  const dropNames = buildStringTable(dropStrings.map((name) => ({ name, entries: parseStringFile(input.strings[name]!) })));
  const drops = hasDrops
    ? transformDrops(
        { treasureClasses: t('treasureclassex'), itemRatio: t('itemratio'), monStats: t('monstats'), superUniques: t('superuniques'), levels: t('levels') },
        { bases, itemTypes, uniques },
        dropNames.get,
        ctx,
      )
    : { monsters: [], treasureClasses: {}, itemRatio: [] };

  if (!input.images) ctx.warn('hd/ 또는 layouts/ 없음 — 아이템 그림 연결이 비어 있음');
  const itemImages = input.images ? transformItemImages(input.images, bases, uniques, ctx) : { images: {}, variants: {}, bases: {}, uniques: {}, coloring: { ranges: {}, colors: {}, rangeOverrides: {}, colorOverrides: {} } };

  // ---- 상호 참조 검증 (경고만) ----
  const typeCodes = new Set(itemTypes.map((x) => x.code));
  const propCodes = new Set(properties.map((x) => x.code));
  const groupCodes = new Set(propertyGroups.map((x) => x.code));
  const statNames = new Set(stats.map((x) => x.stat));
  const baseCodes = new Set<string>();

  for (const b of bases) {
    if (baseCodes.has(b.code)) ctx.warn(`bases: 중복 코드 "${b.code}"`);
    baseCodes.add(b.code);
    for (const tc of [b.type, b.type2]) {
      if (tc && !typeCodes.has(tc)) ctx.warn(`bases: "${b.code}" 의 타입 "${tc}" 없음`);
    }
  }
  for (const a of affixes) {
    for (const tc of [...a.includeTypes, ...a.excludeTypes]) {
      if (!typeCodes.has(tc)) ctx.warn(`affixes: ${a.id}(${a.nameKey}) 의 타입 "${tc}" 없음`);
    }
    for (const m of a.mods) {
      if (!propCodes.has(m.property) && groupCodes.has(m.property)) {
        m.propertyGroup = true;
      } else if (!propCodes.has(m.property)) {
        ctx.warn(`affixes: ${a.id}(${a.nameKey}) 의 속성 "${m.property}" 없음`);
      }
    }
  }
  for (const u of uniques) {
    if (!baseCodes.has(u.baseCode)) ctx.warn(`uniques: ${u.id}(${u.key}) 의 베이스 "${u.baseCode}" 없음`);
    for (const m of [...u.mods, ...(u.setBonus ?? []).flatMap((b) => b.mods)]) {
      if (!propCodes.has(m.property) && groupCodes.has(m.property)) m.propertyGroup = true;
      else if (!propCodes.has(m.property)) ctx.warn(`uniques: ${u.id}(${u.key}) 의 속성 "${m.property}" 없음`);
    }
  }
  for (const s of sets) {
    if (!uniques.some((u) => u.setKey === s.key)) ctx.warn(`sets: "${s.key}" 의 아이템 없음`);
    for (const m of setMods(s)) {
      if (!propCodes.has(m.property) && groupCodes.has(m.property)) m.propertyGroup = true;
      else if (!propCodes.has(m.property)) ctx.warn(`sets: "${s.key}" 의 속성 "${m.property}" 없음`);
    }
  }
  for (const c of crafts) {
    for (const i of c.inputs) {
      if (!baseCodes.has(i.code) && !typeCodes.has(i.code)) ctx.warn(`crafts: ${c.id} 의 재료 "${i.code}" 없음`);
    }
    for (const m of c.mods) {
      if (!propCodes.has(m.property) && groupCodes.has(m.property)) m.propertyGroup = true;
      else if (!propCodes.has(m.property)) ctx.warn(`crafts: ${c.id} 의 속성 "${m.property}" 없음`);
    }
  }
  for (const c of sunderCharms) {
    for (const code of c.materials) if (!baseCodes.has(code)) ctx.warn(`sunderCharms: ${c.id} 의 재료 "${code}" 없음`);
  }
  for (const r of runes) {
    for (const m of [...r.weaponMods, ...r.armorMods, ...r.shieldMods]) {
      if (!propCodes.has(m.property)) ctx.warn(`runes: ${r.code} 의 속성 "${m.property}" 없음`);
    }
  }
  for (const code of gamble.baseCodes) {
    if (!baseCodes.has(code)) ctx.warn(`gamble: 베이스 "${code}" 없음`);
  }
  for (const p of properties) {
    for (const s of p.stats) {
      if (s.stat && !statNames.has(s.stat)) {
        ctx.warn(`properties: "${p.code}" 의 스탯 "${s.stat}" 없음`);
      }
    }
  }
  for (const g of propertyGroups) {
    for (const o of g.options) {
      if (!propCodes.has(o.property)) {
        ctx.warn(`propertyGroups: "${g.code}" 의 속성 "${o.property}" 없음`);
      }
    }
  }
  for (const o of strings.overridden) {
    ctx.warn(`strings: "${o.key}" 를 ${o.to} 가 ${o.from} 위에 덮어씀`);
  }

  const stringsRecord: StringsRecord = Object.fromEntries(strings.entries());

  return {
    meta: {
      schemaVersion: 1,
      patch: input.patch,
      sources: {
        excel: [...EXCEL_FILES, ...OPTIONAL_EXCEL_FILES]
          .filter((f) => input.excel[f] !== undefined)
          .map((f) => `${f}.txt`),
        strings: [...stringFiles, ...dropStrings].map((f) => `${f}.json`),
      },
      counts: {
        itemTypes: itemTypes.length,
        bases: bases.length,
        affixes: affixes.length,
        properties: properties.length,
        propertyGroups: propertyGroups.length,
        stats: stats.length,
        skills: skills.length,
        itemSkills: itemSkills.length,
        skillTabs: skillTabs.length,
        uniques: uniques.length,
        sets: sets.length,
        runewords: runewords.length,
        runes: runes.length,
        crafts: crafts.length,
        sunderCharms: sunderCharms.length,
        gamble: gamble.baseCodes.length,
        itemImages: Object.keys(itemImages.images).length,
        dropMonsters: drops.monsters.length,
        treasureClasses: Object.keys(drops.treasureClasses).length,
        strings: Object.keys(stringsRecord).length,
      },
      warnings: ctx.warnings,
    },
    itemTypes,
    bases,
    affixes,
    properties,
    propertyGroups,
    stats,
    skills,
    itemSkills,
    skillTabs,
    uniques,
    sets,
    runewords,
    runes,
    crafts,
    sunderCharms,
    gamble,
    itemImages,
    drops,
    strings: stringsRecord,
  };
}
