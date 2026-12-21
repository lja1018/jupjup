import type { AffixModRecord, RuneRecord } from '../schema.ts';
import { int, optStr, str, type TsvRow, type TsvTable } from '../tsv.ts';

/** Gems.txt 의 "<자리>Mod1~3" 열 → 옵션 (접사와 같은 형태) */
function socketMods(row: TsvRow, place: 'weapon' | 'helm' | 'shield'): AffixModRecord[] {
  const mods: AffixModRecord[] = [];
  for (let n = 1; n <= 3; n++) {
    const col = (name: string) => `${place}mod${n}${name}`;
    const property = str(row, col('code'));
    if (!property) continue;
    const mod: AffixModRecord = { property, min: int(row, col('min')), max: int(row, col('max')) };
    const param = optStr(row, col('param'));
    if (param !== undefined) mod.param = param;
    mods.push(mod);
  }
  return mods;
}

/** Gems.txt → 룬을 무기·방어구에 박았을 때의 옵션. 룬만 (letter = 룬워드 글자가 있는 행), 보석 제외 */
export function transformRunes(table: TsvTable): RuneRecord[] {
  return table.rows
    .filter((row) => str(row, 'code') && str(row, 'letter'))
    .map((row) => ({ code: str(row, 'code'), weaponMods: socketMods(row, 'weapon'), armorMods: socketMods(row, 'helm'), shieldMods: socketMods(row, 'shield') }));
}
