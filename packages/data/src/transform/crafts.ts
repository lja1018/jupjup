import type { CraftModRecord, CraftRecipeRecord, CubeInputRecord } from '../schema.ts';
import { bool, int, numbered, optInt, optStr, str, type TsvTable } from '../tsv.ts';

/** `"fhl,mag,upg"` → ['fhl', 'mag', 'upg'] (쉼표가 든 칸은 원본에 따옴표째 들어 있음) */
function tokens(cell: string): string[] {
  return cell.replace(/"/g, '').split(',').map((x) => x.trim()).filter(Boolean);
}

function parseInput(cell: string): CubeInputRecord {
  const [code = '', ...rest] = tokens(cell);
  const qty = rest.find((x) => x.startsWith('qty='));
  return {
    code,
    qualifiers: rest.filter((x) => x !== qty),
    quantity: qty ? Number.parseInt(qty.slice('qty='.length), 10) || 1 : 1,
  };
}

/**
 * CubeMain.txt → 크래프트 레시피 (첫 결과물이 crf 이고 enabled=1 인 행만).
 * 다른 큐브 조합(룬·보석 승급, 업그레이드 등)은 넣지 않는다.
 */
export function transformCrafts(table: TsvTable): CraftRecipeRecord[] {
  const out: CraftRecipeRecord[] = [];
  table.rows.forEach((row, rowIndex) => {
    if (!bool(row, 'enabled') || !tokens(str(row, 'output')).includes('crf')) return;
    const mods: CraftModRecord[] = [];
    for (let n = 1; n <= 5; n++) {
      const property = str(row, `mod ${n}`);
      if (!property) continue;
      const mod: CraftModRecord = { property, min: int(row, `mod ${n} min`), max: int(row, `mod ${n} max`) };
      const param = optStr(row, `mod ${n} param`);
      if (param !== undefined) mod.param = param;
      const chance = int(row, `mod ${n} chance`);
      if (chance > 0) mod.chance = chance;
      mods.push(mod);
    }
    const rec: CraftRecipeRecord = {
      id: `c${rowIndex}`,
      description: str(row, 'description').replace(/^"|"$/g, ''),
      inputs: numbered(table, row, /^input (\d+)$/).map(parseInput),
      levelRatio: { character: int(row, 'plvl'), item: int(row, 'ilvl') },
      mods,
    };
    const level = optInt(row, 'lvl');
    if (level) rec.level = level;
    const first = optInt(row, 'firstladderseason');
    const last = optInt(row, 'lastladderseason');
    if (first !== undefined) rec.firstLadderSeason = first;
    if (last !== undefined) rec.lastLadderSeason = last;
    out.push(rec);
  });
  return out;
}
