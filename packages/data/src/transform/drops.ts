import type { DropMonsterRecord, DropsRecord, ItemBaseRecord, ItemRatioRecord, ItemTypeRecord, LocalizedString, PerDifficulty, TreasureClassRecord, UniqueItemRecord } from '../schema.ts';
import { cleanName } from '../strings.ts';
import { bool, int, str, type TsvRow, type TsvTable } from '../tsv.ts';
import type { TransformContext } from './context.ts';

/**
 * TreasureClassEx·ItemRatio·MonStats·SuperUniques·Levels → 보스·슈퍼유니크의 드롭 표.
 * 공포의 영역(Desecrated)·전령(herald)은 다루지 않는다 (사용자 2026-12-26) — 그 조건의 표는 여기서 뺀다.
 *
 * 파일에 없는 규칙의 근거 = D2MOO (1.10f 게임 코드를 복원한 공개 저장소, https://github.com/ThePhrozenKeep/D2MOO):
 * - 몬스터 레벨: Monster.cpp (나이트메어·헬은 지역 레벨, boss 는 MonStats 값 그대로) + MonsterUnique.cpp UMod4_LevelBonus (유니크 몬스터 +3)
 * - 드롭 표 올리기: Items.cpp ITEMS_DropTreasureClassById, MonsterTbls.cpp GetTreasureClassExRecordFromIdAndLevel
 */

export interface DropTables {
  treasureClasses: TsvTable;
  itemRatio: TsvTable;
  monStats: TsvTable;
  superUniques: TsvTable;
  levels: TsvTable;
}

/** 열 이름 뒤에 붙는 난이도 표시 (노멀·나이트메어·헬) */
const DIFFICULTIES = ['', '(n)', '(h)'] as const;

/** 액트 보스와 그 밖의 보스: MonStats Id → 나오는 지역(Levels Id). 퀘스트 표(TreasureClassQuest)가 있는 다섯이 액트 보스 */
const BOSSES: Record<string, number> = { andariel: 37, duriel: 73, mephisto: 102, diablo: 108, baalcrab: 132, bloodraven: 17, izual: 105 };

/**
 * 슈퍼유니크(SuperUniques 의 Superunique 열) → 나오는 지역(Levels Id). 이어 주는 표가 파일에 없어 공개 몬스터 목록
 * (mmoso.com/d2r-database/Monsters, maxroll.gg/d2/resources/bosses)을 보고 적었다.
 * 여기에 없는 행(윙드 데스, 액스 드웰러 등 10개)은 두 목록 모두에 없는 몬스터라 뺀다.
 */
const SUPER_UNIQUE_AREAS: Record<string, number> = {
  Bishibosh: 3, Bonebreak: 18, Coldcrow: 9, Rakanishu: 4, 'Treehead WoodFist': 5, Griswold: 38, 'The Countess': 25, 'Pitspawn Fouldog': 30,
  Boneash: 33, 'The Smith': 28, Corpsefire: 8, 'The Cow King': 39,
  Radament: 49, 'Bloodwitch the Wild': 60, Fangskin: 61, Beetleburst: 43, Leatherarm: 59, 'Coldworm the Burrower': 64, 'Fire Eye': 54, 'Dark Elder': 44,
  'The Summoner': 74, 'Ancient Kaa the Soulless': 66,
  'Web Mage the Burning': 85, 'Witch Doctor Endugu': 91, Stormtree: 79, 'Sarina the Battlemaid': 94, 'Icehawk Riftwing': 92,
  'Ismail Vilehand': 83, 'Geleb Flamefinger': 83, 'Toorc Icefist': 83, 'Bremm Sparkfist': 102, 'Wyand Voidfinger': 102, 'Maffer Dragonhand': 102,
  'Infector of Souls': 108, 'Lord De Seis': 108, 'Grand Vizier of Chaos': 108, 'The Feature Creep': 107,
  'Siege Boss': 110, 'Dac Farren': 110, 'Megaflow Rectifier': 111, 'Eyeback Unleashed': 111, 'Sharp Tooth Sayer': 111, 'Threash Socket': 112,
  'Bonesaw Breaker': 115, Frozenstein: 114, 'Snapchip Shatter': 119, Pindleskin: 121, 'Nihlathak Boss': 124,
  'Baal Subject 1': 131, 'Baal Subject 2': 131, 'Baal Subject 3': 131, 'Baal Subject 4': 131, 'Baal Subject 5': 131,
};

/** 유니크 몬스터가 아니라 보통 몬스터로 배치돼 +3 이 없는 것 (공개 목록의 레벨이 MonStats 값 그대로: 소환사 80, 그리스월드 84) */
const NO_LEVEL_BONUS = new Set(['The Summoner', 'Griswold']);
const UNIQUE_LEVEL_BONUS = 3;

/** 공포의 영역이 아니고 전령이 아닌 상태에서 조건이 맞는지. 난이도 조건은 헬뿐 */
function conditionHolds(calc: string, hell: boolean, where: string, ctx: TransformContext): boolean {
  if (!calc) return true;
  if (/heraldtier|MonsterTestElite/i.test(calc)) return false;
  return calc.split('*').every((part) => {
    const c = part.replace(/^\((.*)\)$/, '$1').replace(/\s/g, '').toLowerCase();
    if (c === "cond('desecrated')==0") return true;
    if (c === "cond('desecrated')") return false;
    if (c === "cond('difficulty',hell)") return hell;
    ctx.warn(`drops: ${where} 의 조건 "${calc}" 을 모름`);
    return false;
  });
}

export function transformItemRatio(table: TsvTable): ItemRatioRecord[] {
  // Version 1 = 확장판 (0 은 클래식)
  return table.rows.filter((r) => int(r, 'version') === 1).map((r) => ({
    exceptional: bool(r, 'uber'),
    classSpecific: bool(r, 'class specific'),
    unique: ratio(r, 'unique'),
    set: ratio(r, 'set'),
    rare: ratio(r, 'rare'),
    magic: ratio(r, 'magic'),
  }));
}
const ratio = (r: TsvRow, k: string) => ({ base: int(r, k), divisor: int(r, `${k}divisor`), min: int(r, `${k}min`) });

export function transformDrops(
  t: DropTables,
  refs: { bases: ItemBaseRecord[]; itemTypes: ItemTypeRecord[]; uniques: UniqueItemRecord[] },
  names: (key: string) => LocalizedString | undefined,
  ctx: TransformContext,
): DropsRecord {
  const rows = t.treasureClasses.rows;
  const rowIndex = new Map(rows.map((r, i) => [str(r, 'treasure class'), i]));
  const levels = new Map(t.levels.rows.map((r) => [str(r, 'id'), r]));
  const monStats = new Map(t.monStats.rows.map((r) => [str(r, 'id').toLowerCase(), r]));
  const nameOf = (key: string, where: string): LocalizedString => {
    const s = names(key);
    if (!s) ctx.warn(`drops: ${where} 의 이름 "${key}" 없음`);
    return s ? { ko: cleanName(s.ko), en: cleanName(s.en) } : { ko: '', en: key };
  };

  /** 나이트메어·헬에서 boss 가 아니면, 같은 group 의 이어지는 행 중 몬스터 레벨을 넘지 않는 마지막 표로 올라간다 */
  const upgraded = (name: string, level: number): string => {
    let i = rowIndex.get(name);
    if (i === undefined) return name;
    const group = int(rows[i]!, 'group');
    while (group && rows[i + 1] && int(rows[i + 1]!, 'group') === group && int(rows[i + 1]!, 'level') <= level) i++;
    return str(rows[i]!, 'treasure class');
  };

  const monster = (id: string, kind: DropMonsterRecord['kind'], nameKey: string, stats: TsvRow, areaId: number, tcs: string[], questTcs: string[], bonus: number): DropMonsterRecord | undefined => {
    const area = levels.get(String(areaId));
    if (!area) {
      ctx.warn(`drops: ${id} 의 지역 ${areaId} 없음`);
      return undefined;
    }
    const boss = bool(stats, 'boss');
    const level = DIFFICULTIES.map((d, i) => (boss || i === 0 ? int(stats, `level${d}`) : int(area, `monlvlex${d}`)) + bonus);
    const treasureClasses = tcs.map((name, i) => (boss || i === 0 ? name : upgraded(name, level[i]!)));
    for (const name of [...treasureClasses, ...questTcs]) if (!rowIndex.has(name)) ctx.warn(`drops: ${id} 의 드롭 표 "${name}" 없음`);
    return {
      id,
      kind,
      name: nameOf(nameKey, id),
      act: int(area, 'act') + 1,
      area: nameOf(str(area, 'levelname'), `지역 ${areaId}`),
      levels: level as PerDifficulty<number>,
      treasureClasses: treasureClasses as PerDifficulty<string>,
      // 퀘스트 표가 평소와 같으면(안다리엘) 고를 것이 없다
      ...(questTcs.some((q, i) => q !== treasureClasses[i]) ? { questTreasureClasses: questTcs as PerDifficulty<string> } : {}),
    };
  };

  const monsters: DropMonsterRecord[] = [];
  for (const [id, area] of Object.entries(BOSSES)) {
    const stats = monStats.get(id);
    if (!stats) {
      ctx.warn(`drops: MonStats "${id}" 없음`);
      continue;
    }
    const tcs = DIFFICULTIES.map((d) => str(stats, `treasureclass${d}`));
    const quest = DIFFICULTIES.map((d) => str(stats, `treasureclassquest${d}`));
    const hasQuest = quest.every(Boolean);
    const m = monster(id, hasQuest ? 'actBoss' : 'boss', str(stats, 'namestr'), stats, area, tcs, hasQuest ? quest : [], 0);
    if (m) monsters.push(m);
  }
  const superUniques = new Map(t.superUniques.rows.map((r) => [str(r, 'superunique'), r]));
  for (const [id, area] of Object.entries(SUPER_UNIQUE_AREAS)) {
    const row = superUniques.get(id);
    const stats = row && monStats.get(str(row, 'class').toLowerCase());
    if (!row || !stats) {
      ctx.warn(`drops: 슈퍼유니크 "${id}" 없음`);
      continue;
    }
    const m = monster(id, 'superUnique', str(row, 'name'), stats, area, DIFFICULTIES.map((d) => str(row, `tc${d}`)), [], NO_LEVEL_BONUS.has(id) ? 0 : UNIQUE_LEVEL_BONUS);
    if (m) monsters.push(m);
  }

  // ---- 위 몬스터에서 닿는 드롭 표만 ----
  const baseCodes = new Set(refs.bases.map((b) => b.code));
  const autoTypes = new Set(refs.itemTypes.filter((x) => x.treasureClass).map((x) => x.code));
  /** 아이템 타입 + 레벨로 자동으로 만들어지는 표 (armo60). 내용은 core 가 베이스 목록에서 만든다 */
  const isAuto = (code: string) => autoTypes.has(/^([a-z0-9]*[a-z])\d+$/.exec(code)?.[1] ?? '');
  const treasureClasses: Record<string, TreasureClassRecord> = {};
  const visit = (name: string, hell: boolean) => {
    if (treasureClasses[name]) return;
    const row = rows[rowIndex.get(name) ?? -1];
    if (!row) return;
    const rec: TreasureClassRecord = { picks: int(row, 'picks') || 1, noDrop: int(row, 'nodrop'), items: [] };
    treasureClasses[name] = rec;
    const quality = { unique: int(row, 'unique'), set: int(row, 'set'), rare: int(row, 'rare'), magic: int(row, 'magic') };
    if (Object.values(quality).some(Boolean)) rec.quality = quality;
    for (let n = 1; n <= 10; n++) {
      // "gld,mul=1280" 의 뒷부분은 골드 양이라 쓰지 않는다
      const code = str(row, `item${n}`).split(',')[0]!.replace(/^"|"$/g, '');
      const weight = int(row, `prob${n}`);
      if (!code || weight <= 0) continue;
      const child = rows[rowIndex.get(code) ?? -1];
      if (!baseCodes.has(code) && child) {
        // 조건이 안 맞는 칸은 없는 것으로 본다 (칸을 건너뛰고 다음 칸) — D2R 에서 생긴 열이라 근거 없는 가정, 로컬 TODO.md
        if (!conditionHolds(str(child, 'conditioncalc'), hell, code, ctx)) continue;
        rec.items.push([code, weight]);
        visit(code, hell);
      } else {
        if (!baseCodes.has(code) && !isAuto(code)) ctx.warn(`drops: 드롭 표 "${name}" 의 "${code}" 없음`);
        rec.items.push([code, weight]);
      }
    }
  };
  // 헬 조건이 붙은 표는 헬 표에서만 닿으므로 헬부터 훑어도 결과가 같다
  for (const m of monsters) {
    for (const d of [2, 1, 0] as const) {
      for (const name of [m.treasureClasses[d], m.questTreasureClasses?.[d]]) if (name) visit(name, d === 2);
    }
  }
  return { monsters, treasureClasses, itemRatio: transformItemRatio(t.itemRatio) };
}

/** 유니크·세트의 드롭 조건 (DropConditionCalc). 지금 파일에는 '헬에서만' 뿐이다 */
export function dropsOnlyInHell(row: TsvRow, where: string, ctx: TransformContext): boolean {
  const calc = str(row, 'dropconditioncalc');
  if (!calc) return false;
  if (!conditionHolds(calc, true, where, ctx)) ctx.warn(`drops: ${where} 의 조건 "${calc}" 은 다루지 않음`);
  return !conditionHolds(calc, false, where, { ...ctx, warn: () => {} });
}
