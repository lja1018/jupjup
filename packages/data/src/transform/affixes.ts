import type { AffixModRecord, AffixRecord } from '../schema.ts';
import {
  bool,
  int,
  isSeparatorRow,
  numbered,
  optInt,
  optStr,
  str,
  type TsvTable,
} from '../tsv.ts';
import type { TransformContext } from './context.ts';

/**
 * 원본 데이터의 타입 코드 오타 보정. `staff` 는 존재하지 않는 코드이고 지팡이는 `staf`.
 * 소서리스 스킬 트리 접사(Burning 등)가 지팡이에 붙는 것은 사용자가 게임에서 확인함 (2026-12-06).
 */
export const TYPE_CODE_FIXES: Record<string, string> = { staff: 'staf' };

function fixTypes(codes: string[], ctx: TransformContext, where: string): string[] {
  return codes.map((c) => {
    const fixed = TYPE_CODE_FIXES[c];
    if (!fixed) return c;
    ctx.warn(`${where}: 타입 코드 '${c}' → '${fixed}' 로 보정`);
    return fixed;
  });
}

export function transformAffixes(
  table: TsvTable,
  kind: Exclude<AffixRecord['kind'], 'superior'>,
  ctx: TransformContext,
): AffixRecord[] {
  const file = { prefix: 'MagicPrefix', suffix: 'MagicSuffix', auto: 'AutoMagic' }[kind];
  const modIndexes = table.keys
    .map((k) => /^mod(\d+)code$/.exec(k)?.[1])
    .filter((n): n is string => n !== undefined)
    .sort((a, b) => Number(a) - Number(b));

  const out: AffixRecord[] = [];
  table.rows.forEach((row, rowIndex) => {
    if (isSeparatorRow(row, 'name')) return;
    const nameKey = str(row, 'name');
    const id = `${kind[0]}${rowIndex}`;

    const mods: AffixModRecord[] = [];
    for (const n of modIndexes) {
      const property = str(row, `mod${n}code`);
      if (!property) continue;
      const mod: AffixModRecord = {
        property,
        min: int(row, `mod${n}min`),
        max: int(row, `mod${n}max`),
      };
      const param = optStr(row, `mod${n}param`);
      if (param !== undefined) mod.param = param;
      mods.push(mod);
    }

    const rec: AffixRecord = {
      id,
      kind,
      nameKey,
      name: ctx.name(nameKey, nameKey, `${file} ${id}`),
      version: int(row, 'version'),
      spawnable: bool(row, 'spawnable'),
      rare: bool(row, 'rare'),
      level: int(row, 'level'),
      levelReq: int(row, 'levelreq'),
      frequency: int(row, 'frequency'),
      group: int(row, 'group'),
      mods,
      includeTypes: fixTypes(numbered(table, row, /^itype(\d+)$/), ctx, `${file} ${id} ${nameKey}`),
      excludeTypes: fixTypes(numbered(table, row, /^etype(\d+)$/), ctx, `${file} ${id} ${nameKey}`),
    };
    const maxLevel = optInt(row, 'maxlevel');
    if (maxLevel) rec.maxLevel = maxLevel;
    const classSpecific = optStr(row, 'classspecific');
    if (classSpecific) rec.classSpecific = classSpecific;
    const classCode = optStr(row, 'class');
    if (classCode) rec.classCode = classCode;
    const transformColor = optStr(row, 'transformcolor');
    if (transformColor) rec.transformColor = transformColor;
    const classLevelReq = optInt(row, 'classlevelreq');
    if (classLevelReq) rec.classLevelReq = classLevelReq;
    out.push(rec);
  });
  return out;
}
