import type { AffixModRecord, UniqueItemRecord } from '../schema.ts';
import { bool, int, isSeparatorRow, optInt, optStr, str, type TsvTable } from '../tsv.ts';
import type { TransformContext } from './context.ts';

/**
 * UniqueItems.txt / SetItems.txt → 고정 옵션 아이템.
 * 옵션은 prop/par/min/max 열 (접사와 같은 형태라 core 의 resolveMod 를 그대로 쓴다).
 * 세트 부분 보너스(aprop{n}a/b — 세트 아이템 n+1 개 착용 시)는 setBonus 로 보존.
 * 세트 전체 보너스(Sets.txt)는 아직 안 넣는다 (TODO.md).
 */
export function transformUniqueItems(table: TsvTable, kind: UniqueItemRecord['kind'], ctx: TransformContext): UniqueItemRecord[] {
  const file = kind === 'unique' ? 'UniqueItems' : 'SetItems';
  const propIndexes = table.keys
    .map((k) => /^prop(\d+)$/.exec(k)?.[1])
    .filter((n): n is string => n !== undefined)
    .sort((a, b) => Number(a) - Number(b));

  const out: UniqueItemRecord[] = [];
  table.rows.forEach((row, rowIndex) => {
    if (isSeparatorRow(row, 'index')) return;
    const key = str(row, 'index');
    const baseCode = str(row, kind === 'unique' ? 'code' : 'item');
    if (!baseCode) return; // 구분 행 (예: "Expansion")
    const id = `${kind === 'unique' ? 'u' : 's'}${rowIndex}`;

    const mods: AffixModRecord[] = [];
    for (const n of propIndexes) {
      const property = str(row, `prop${n}`);
      if (!property) continue;
      const mod: AffixModRecord = { property, min: int(row, `min${n}`), max: int(row, `max${n}`) };
      const param = optStr(row, `par${n}`);
      if (param !== undefined) mod.param = param;
      mods.push(mod);
    }

    const rec: UniqueItemRecord = {
      id,
      kind,
      key,
      name: ctx.name(key, key, `${file} ${id}`),
      baseCode,
      level: int(row, 'lvl'),
      levelReq: int(row, 'lvl req'),
      spawnable: bool(row, 'spawnable') && !bool(row, 'disabled'),
      mods,
    };
    const invColor = optStr(row, 'invtransform');
    if (invColor) rec.invColor = invColor;
    if (kind === 'set') {
      const setKey = str(row, 'set');
      if (setKey) {
        rec.setKey = setKey;
        rec.setName = ctx.name(setKey, setKey, `${file} ${id} set`);
      }
      const bonus: NonNullable<UniqueItemRecord['setBonus']> = [];
      for (let n = 1; n <= 5; n++) {
        const bmods: AffixModRecord[] = [];
        for (const ab of ['a', 'b']) {
          const property = str(row, `aprop${n}${ab}`);
          if (!property) continue;
          const mod: AffixModRecord = { property, min: int(row, `amin${n}${ab}`), max: int(row, `amax${n}${ab}`) };
          const param = optStr(row, `apar${n}${ab}`);
          if (param !== undefined) mod.param = param;
          bmods.push(mod);
        }
        if (bmods.length) bonus.push({ items: n + 1, mods: bmods });
      }
      if (bonus.length) rec.setBonus = bonus;
    }
    const first = optInt(row, 'firstladderseason');
    const last = optInt(row, 'lastladderseason');
    if (first !== undefined) rec.firstLadderSeason = first;
    if (last !== undefined) rec.lastLadderSeason = last;
    out.push(rec);
  });
  return out;
}
