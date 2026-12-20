import type { BaseCategory, BaseTier, ItemBaseRecord } from '../schema.ts';
import { bool, int, isSeparatorRow, optInt, optStr, str, type TsvTable } from '../tsv.ts';
import type { TransformContext } from './context.ts';

export function transformBases(
  table: TsvTable,
  category: BaseCategory,
  ctx: TransformContext,
): ItemBaseRecord[] {
  const out: ItemBaseRecord[] = [];
  const file = { weapon: 'Weapons', armor: 'Armor', misc: 'Misc' }[category];
  for (const row of table.rows) {
    if (isSeparatorRow(row, 'code')) continue;
    const code = str(row, 'code');
    const nameKey = str(row, 'namestr') || code;
    const rec: ItemBaseRecord = {
      code,
      category,
      nameKey,
      name: ctx.name(nameKey, str(row, 'name'), `${file} ${code}`),
      type: str(row, 'type'),
      level: int(row, 'level'),
      levelReq: int(row, 'levelreq'),
      magicLevel: int(row, 'magic lvl'),
      maxSockets: int(row, 'gemsockets'),
      reqStr: int(row, 'reqstr'),
      reqDex: int(row, 'reqdex'),
      spawnable: bool(row, 'spawnable'),
      version: int(row, 'version'),
      noDurability: bool(row, 'nodurability'),
      quest: bool(row, 'quest'),
    };

    const autoPrefix = optInt(row, 'auto prefix');
    if (autoPrefix) rec.autoPrefix = autoPrefix;

    const invTrans = optInt(row, 'invtrans');
    if (invTrans) rec.invTrans = invTrans;

    const type2 = optStr(row, 'type2');
    if (type2) rec.type2 = type2;

    const normCode = optStr(row, 'normcode');
    const uberCode = optStr(row, 'ubercode');
    const ultraCode = optStr(row, 'ultracode');
    if (normCode) rec.normCode = normCode;
    if (uberCode) rec.uberCode = uberCode;
    if (ultraCode) rec.ultraCode = ultraCode;
    const tier = tierOf(code, normCode, uberCode, ultraCode);
    if (tier) rec.tier = tier;

    const durability = optInt(row, 'durability');
    if (durability !== undefined) rec.durability = durability;

    if (category === 'weapon') {
      rec.weapon = {
        minDam: int(row, 'mindam'),
        maxDam: int(row, 'maxdam'),
        twoHanded: bool(row, '2handed'),
        oneOrTwoHanded: bool(row, '1or2handed'),
        speed: int(row, 'speed'),
        rangeAdder: int(row, 'rangeadder'),
        strBonus: int(row, 'strbonus'),
        dexBonus: int(row, 'dexbonus'),
      };
      const extra = {
        twoHandMinDam: optInt(row, '2handmindam'),
        twoHandMaxDam: optInt(row, '2handmaxdam'),
        minMisDam: optInt(row, 'minmisdam'),
        maxMisDam: optInt(row, 'maxmisdam'),
      };
      for (const [k, v] of Object.entries(extra)) {
        if (v !== undefined) (rec.weapon as Record<string, unknown>)[k] = v;
      }
    } else if (category === 'armor') {
      rec.armor = {
        minAc: int(row, 'minac'),
        maxAc: int(row, 'maxac'),
        block: int(row, 'block'),
        speed: int(row, 'speed'),
      };
    }
    out.push(rec);
  }
  return out;
}

function tierOf(
  code: string,
  norm?: string,
  uber?: string,
  ultra?: string,
): BaseTier | undefined {
  if (code === norm) return 'normal';
  if (code === uber) return 'exceptional';
  if (code === ultra) return 'elite';
  return undefined;
}
