import type { AffixModRecord, AffixRecord } from '../schema.ts';
import { bool, int, optStr, str, type TsvTable } from '../tsv.ts';

/** QualityItems.txt 플래그 열 → ItemTypes 코드 */
const FLAG_TYPES: Record<string, string[]> = {
  armor: ['tors', 'helm'],
  weapon: ['weap'],
  shield: ['shld'],
  scepter: ['scep'],
  wand: ['wand'],
  staff: ['staf'],
  bow: ['bow', 'xbow'],
  boots: ['boot'],
  gloves: ['glov'],
  belt: ['belt'],
};

/**
 * QualityItems.txt → 상급(Superior) 품질 옵션. 접사와 같은 형태로 kind 'superior' (아이템당 하나).
 * 플래그 열→타입 매핑(armor = 갑옷+투구 등)은 데이터 파일에 없는 해석 — TODO.md
 */
export function transformQualityItems(table: TsvTable): AffixRecord[] {
  const out: AffixRecord[] = [];
  table.rows.forEach((row, rowIndex) => {
    const mods: AffixModRecord[] = [];
    for (const n of [1, 2]) {
      const property = str(row, `mod${n}code`);
      if (!property) continue;
      const mod: AffixModRecord = { property, min: int(row, `mod${n}min`), max: int(row, `mod${n}max`) };
      const param = optStr(row, `mod${n}param`);
      if (param !== undefined && param !== '0') mod.param = param;
      mods.push(mod);
    }
    if (mods.length === 0) return;
    out.push({
      id: `q${rowIndex}`,
      kind: 'superior',
      nameKey: 'Superior',
      name: { ko: '상급', en: 'Superior' },
      version: 0,
      spawnable: true,
      rare: false,
      level: 0,
      levelReq: 0,
      frequency: 1,
      group: -1,
      mods,
      includeTypes: Object.entries(FLAG_TYPES).flatMap(([flag, types]) => (bool(row, flag) ? types : [])),
      excludeTypes: [],
    });
  });
  return out;
}
