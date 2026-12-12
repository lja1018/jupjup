import type { PropertyGroupRecord, PropertyRecord, StatRecord } from '../schema.ts';
import { bool, isSeparatorRow, optInt, optStr, str, type TsvTable } from '../tsv.ts';
import type { TransformContext } from './context.ts';

export function transformStats(table: TsvTable, ctx: TransformContext): StatRecord[] {
  const out: StatRecord[] = [];
  table.rows.forEach((row, rowIndex) => {
    if (isSeparatorRow(row, 'stat')) return;
    const stat = str(row, 'stat');
    const where = `ItemStatCost ${stat}`;
    // 스탯 ID 는 행 순서. D2R 은 *ID 주석 열도 제공하므로 있으면 그쪽을 신뢰
    const rec: StatRecord = {
      stat,
      id: optInt(row, '*id') ?? optInt(row, 'id') ?? rowIndex,
      signed: bool(row, 'signed'),
    };
    assign(rec, {
      saveBits: optInt(row, 'save bits'),
      saveAdd: optInt(row, 'save add'),
      saveParamBits: optInt(row, 'save param bits'),
      valShift: optInt(row, 'valshift'),
      encode: optInt(row, 'encode'),
      op: optInt(row, 'op'),
      opParam: optInt(row, 'op param'),
      opBase: optStr(row, 'op base'),
      descPriority: optInt(row, 'descpriority'),
      descFunc: optInt(row, 'descfunc'),
      descVal: optInt(row, 'descval'),
    });

    const desc = texts(ctx, where, {
      pos: optStr(row, 'descstrpos'),
      neg: optStr(row, 'descstrneg'),
      str2: optStr(row, 'descstr2'),
    });
    if (desc) rec.desc = desc;

    const groupId = optInt(row, 'dgrp');
    if (groupId) {
      rec.group = {
        id: groupId,
        ...texts(ctx, `${where} dgrp`, {
          pos: optStr(row, 'dgrpstrpos'),
          neg: optStr(row, 'dgrpstrneg'),
          str2: optStr(row, 'dgrpstr2'),
        }),
      };
      assign(rec.group, { func: optInt(row, 'dgrpfunc'), val: optInt(row, 'dgrpval') });
    }
    out.push(rec);
  });
  return out;
}

export function transformProperties(table: TsvTable): PropertyRecord[] {
  const indexes = table.keys
    .map((k) => /^func(\d+)$/.exec(k)?.[1])
    .filter((n): n is string => n !== undefined)
    .sort((a, b) => Number(a) - Number(b));

  const out: PropertyRecord[] = [];
  for (const row of table.rows) {
    if (isSeparatorRow(row, 'code')) continue;
    const stats: PropertyRecord['stats'] = [];
    for (const n of indexes) {
      const func = optInt(row, `func${n}`);
      if (func === undefined) continue;
      const entry: PropertyRecord['stats'][number] = { func };
      assign(entry, {
        stat: optStr(row, `stat${n}`),
        set: optInt(row, `set${n}`),
        val: optInt(row, `val${n}`),
      });
      stats.push(entry);
    }
    out.push({ code: str(row, 'code'), stats });
  }
  return out;
}

/** 템플릿 키와 해석된 문자열. 키가 하나도 없으면 undefined */
function texts(
  ctx: TransformContext,
  where: string,
  keys: { pos?: string; neg?: string; str2?: string },
): NonNullable<StatRecord['desc']> | undefined {
  const out: NonNullable<StatRecord['desc']> = {};
  let any = false;
  for (const slot of ['pos', 'neg', 'str2'] as const) {
    const key = keys[slot];
    if (!key) continue;
    any = true;
    out[`${slot}Key`] = key;
    const text = ctx.text(key, where);
    if (text) out[slot] = text;
  }
  return any ? out : undefined;
}

/** undefined 값은 건너뛰고 대입 (JSON 출력을 깔끔하게) */
function assign<T extends object>(target: T, values: Partial<T>): void {
  for (const [k, v] of Object.entries(values)) {
    if (v !== undefined) (target as Record<string, unknown>)[k] = v;
  }
}

export function transformPropertyGroups(table: TsvTable): PropertyGroupRecord[] {
  const indexes = table.keys
    .map((k) => /^prop(\d+)$/.exec(k)?.[1])
    .filter((n): n is string => n !== undefined)
    .sort((a, b) => Number(a) - Number(b));

  const out: PropertyGroupRecord[] = [];
  table.rows.forEach((row, rowIndex) => {
    if (isSeparatorRow(row, 'code')) return;
    const options: PropertyGroupRecord['options'] = [];
    for (const n of indexes) {
      const property = str(row, `prop${n}`);
      if (!property) continue;
      const opt: PropertyGroupRecord['options'][number] = {
        property,
        min: optInt(row, `modmin${n}`) ?? 0,
        max: optInt(row, `modmax${n}`) ?? 0,
        chance: optInt(row, `chance${n}`) ?? 0,
      };
      assign(opt, { paramMin: optInt(row, `parmin${n}`), paramMax: optInt(row, `parmax${n}`) });
      options.push(opt);
    }
    out.push({
      code: str(row, 'code'),
      id: optInt(row, '*id') ?? rowIndex,
      pickMode: optInt(row, 'pickmode') ?? 0,
      options,
    });
  });
  return out;
}
