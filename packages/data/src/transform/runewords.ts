import type { AffixModRecord, RunewordRecord } from '../schema.ts';
import { int, optInt, optStr, str, type TsvTable } from '../tsv.ts';
import type { TransformContext } from './context.ts';

/**
 * Runes.txt → 룬워드. complete=1 인 것만 (미완성·비활성 제외).
 * 옵션 T1Code/T1Param/T1Min/T1Max 는 접사와 같은 형태 (core resolveMod 재사용).
 * 래더 전용 여부(first/lastLadderSeason)·추가 패치(*Patch Release) 보존.
 */
export function transformRunewords(table: TsvTable, ctx: TransformContext): RunewordRecord[] {
  const out: RunewordRecord[] = [];
  for (const row of table.rows) {
    const key = str(row, 'name');
    if (!key || str(row, 'complete') !== '1') continue;
    const runes = [1, 2, 3, 4, 5, 6].map((n) => str(row, `rune${n}`)).filter(Boolean);
    const mods: AffixModRecord[] = [];
    for (let n = 1; n <= 7; n++) {
      const property = str(row, `t1code${n}`);
      if (!property) continue;
      const mod: AffixModRecord = { property, min: int(row, `t1min${n}`), max: int(row, `t1max${n}`) };
      const param = optStr(row, `t1param${n}`);
      if (param !== undefined) mod.param = param;
      mods.push(mod);
    }
    const rec: RunewordRecord = {
      key,
      name: ctx.name(key, str(row, '*rune name') || key, `runes ${key}`),
      runes,
      itypes: [1, 2, 3, 4, 5, 6].map((n) => str(row, `itype${n}`)).filter(Boolean),
      etypes: [1, 2, 3].map((n) => str(row, `etype${n}`)).filter(Boolean),
      mods,
    };
    const patch = optStr(row, '*patch release');
    if (patch) rec.patchRelease = patch;
    const first = optInt(row, 'firstladderseason');
    const last = optInt(row, 'lastladderseason');
    if (first !== undefined) rec.firstLadderSeason = first;
    if (last !== undefined) rec.lastLadderSeason = last;
    out.push(rec);
  }
  return out;
}
