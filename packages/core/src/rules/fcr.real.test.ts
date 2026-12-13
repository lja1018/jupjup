import { describe, expect, it } from 'vitest';
import { FCR } from './fcr';
import { storedRules } from './load-rules.test-helper';
import { CLASS_NAMES } from './stat-labels';

describe('광패 (직업별 필요 패캐)', () => {
  it('모든 직업이 한 번씩', () => {
    expect(FCR.classes.map((c) => c.class).sort()).toEqual(Object.keys(CLASS_NAMES).map(Number));
  });

  // 어긋나면 어느 쪽이 맞는지 사용자에게 묻는다 (임의로 맞추지 않기)
  it('광패아뮬 규칙의 패캐 최소치와 같다', () => {
    const fromRules = storedRules
      .filter((r) => r.use?.startsWith('광패아뮬'))
      .map((r) => {
        const min = (stat: string) => r.wanted.find((w) => w.stat === stat);
        return [r.use, min('item_addclassskills')?.param, min('item_fastercastrate')?.min];
      });
    const sort = (xs: unknown[][]) => xs.sort((a, b) => Number(a[1]) - Number(b[1]));
    expect(sort(fromRules)).toEqual(sort(FCR.classes.map((c) => [`광패아뮬 · ${c.short}`, c.class, c.fcr])));
  });
});
