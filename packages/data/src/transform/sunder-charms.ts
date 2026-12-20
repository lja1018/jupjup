import type { SunderCharmRecord, UniqueItemRecord } from '../schema.ts';
import { bool, numbered, str, type TsvTable } from '../tsv.ts';

/**
 * CubeMain.txt → 파괴참(Sunder Charm) 조합법: 유니크(잠복하는 …) + 재료 → 다른 유니크(새로워진 …).
 * 첫 재료와 결과가 모두 유니크 이름인 enabled=1 행만. 같은 재료를 쓰는 일반 매직 아이템 조합(useitem,pre=…)은 여기 걸리지 않는다.
 */
export function transformSunderCharms(table: TsvTable, uniques: readonly UniqueItemRecord[]): SunderCharmRecord[] {
  const keys = new Set(uniques.filter((u) => u.kind === 'unique').map((u) => u.key));
  return table.rows.flatMap((row, rowIndex) => {
    const [input, ...materials] = numbered(table, row, /^input (\d+)$/);
    const output = str(row, 'output');
    if (!bool(row, 'enabled') || input === undefined || !keys.has(input) || !keys.has(output)) return [];
    return [{ id: `c${rowIndex}`, input, output, materials }];
  });
}
