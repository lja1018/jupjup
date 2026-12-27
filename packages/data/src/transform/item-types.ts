import type { ItemTypeRecord } from '../schema.ts';
import { bool, int, isSeparatorRow, optStr, str, type TsvTable } from '../tsv.ts';
import type { TransformContext } from './context.ts';

export function transformItemTypes(table: TsvTable, ctx: TransformContext): ItemTypeRecord[] {
  const records: ItemTypeRecord[] = [];
  for (const row of table.rows) {
    if (isSeparatorRow(row, 'code')) continue;
    const code = str(row, 'code');
    const rec: ItemTypeRecord = {
      code,
      name: str(row, 'itemtype'),
      parents: [str(row, 'equiv1'), str(row, 'equiv2')].filter((c) => c !== ''),
      ancestors: [],
      bodyLocs: [str(row, 'bodyloc1'), str(row, 'bodyloc2')].filter((c) => c !== ''),
      alwaysMagic: bool(row, 'magic'),
      canBeRare: bool(row, 'rare'),
      alwaysNormal: bool(row, 'normal'),
      beltable: bool(row, 'beltable'),
      throwable: bool(row, 'throwable'),
      maxSockets: [int(row, 'maxsockets1'), int(row, 'maxsockets2'), int(row, 'maxsockets3')],
      maxSocketsLevelThreshold: [
        int(row, 'maxsocketslevelthreshold1'),
        int(row, 'maxsocketslevelthreshold2'),
      ],
      rarity: int(row, 'rarity'),
    };
    const staffMods = optStr(row, 'staffmods');
    if (staffMods) rec.staffMods = staffMods;
    const classCode = optStr(row, 'class');
    if (classCode) rec.classCode = classCode;
    if (bool(row, 'treasureclass')) rec.treasureClass = true;
    const storePage = optStr(row, 'storepage');
    if (storePage) rec.storePage = storePage;
    records.push(rec);
  }

  const byCode = new Map<string, ItemTypeRecord>();
  for (const r of records) {
    if (byCode.has(r.code)) ctx.warn(`ItemTypes: 중복 코드 "${r.code}" (뒤 행 사용)`);
    byCode.set(r.code, r);
  }

  for (const r of records) {
    for (const p of r.parents) {
      if (!byCode.has(p)) ctx.warn(`ItemTypes: "${r.code}" 의 상위 타입 "${p}" 없음`);
    }
    r.ancestors = computeAncestors(r.code, byCode, ctx);
  }
  return records;
}

/** BFS — 가까운 상위부터, 중복 제거, 사이클 방지 */
function computeAncestors(
  code: string,
  byCode: Map<string, ItemTypeRecord>,
  ctx: TransformContext,
): string[] {
  const out: string[] = [];
  const seen = new Set<string>([code]);
  const queue = [...(byCode.get(code)?.parents ?? [])];
  while (queue.length > 0) {
    const c = queue.shift()!;
    if (c === code) {
      ctx.warn(`ItemTypes: "${code}" 타입 계층에 사이클`);
      continue;
    }
    if (seen.has(c)) continue;
    seen.add(c);
    const node = byCode.get(c);
    if (!node) continue;
    out.push(c);
    queue.push(...node.parents);
  }
  return out;
}
