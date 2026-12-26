import type { AffixModRecord, SetRecord, UniqueItemRecord } from '../schema.ts';
import { bool, int, isSeparatorRow, optInt, optStr, str, type TsvTable } from '../tsv.ts';
import type { TransformContext } from './context.ts';
import { dropsOnlyInHell } from './drops.ts';

/**
 * UniqueItems.txt / SetItems.txt → 고정 옵션 아이템.
 * 옵션은 prop/par/min/max 열 (접사와 같은 형태라 core 의 resolveMod 를 그대로 쓴다).
 * 세트 부분 보너스(aprop{n}a/b)는 add func 에 따라: 2 = 세트 아이템 n+1 개 착용 시(setBonus), 1 = 세트의 n 번째 다른 아이템과 함께(setBonus.with),
 * 빈칸 = 조건 없이 늘 붙는 옵션(mods). 세트 전체 보너스(Sets.txt)는 transformSets.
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
      rarity: int(row, 'rarity'),
      mods,
    };
    if (dropsOnlyInHell(row, `${file} ${id}`, ctx)) rec.hellOnly = true;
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
        if (!bmods.length) continue;
        const func = str(row, 'add func');
        if (func === '1') {
          const other = table.rows.filter((r) => str(r, 'set') === setKey && str(r, 'index') !== key)[n - 1];
          bonus.push({ items: n + 1, ...(other ? { with: str(other, 'index') } : {}), mods: bmods });
        } else if (func) bonus.push({ items: n + 1, mods: bmods });
        else mods.push(...bmods);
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

/** Sets.txt → 세트 전체 보너스 (개수별 PCode{n}a/b, 전부 착용 FCode1~8) */
export function transformSets(table: TsvTable): SetRecord[] {
  return table.rows.flatMap((row): SetRecord[] => {
    const key = str(row, 'index');
    if (isSeparatorRow(row, 'index')) return [];
    const mod = (kind: 'p' | 'f', n: string): AffixModRecord[] => {
      const property = str(row, `${kind}code${n}`);
      if (!property) return [];
      const param = optStr(row, `${kind}param${n}`);
      return [{ property, min: int(row, `${kind}min${n}`), max: int(row, `${kind}max${n}`), ...(param !== undefined ? { param } : {}) }];
    };
    const partial = [2, 3, 4, 5].map((items) => ({ items, mods: ['a', 'b'].flatMap((ab) => mod('p', `${items}${ab}`)) })).filter((b) => b.mods.length);
    const full = [1, 2, 3, 4, 5, 6, 7, 8].flatMap((n) => mod('f', `${n}`));
    return partial.length || full.length ? [{ key, partial, full }] : [];
  });
}
