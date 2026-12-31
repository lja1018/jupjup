import { bundledCatalog } from '../bundled';
import { describe, expect, it } from 'vitest';
import { searchItems, TYPE_LABELS_KO } from './type-labels';

const catalog = bundledCatalog();

describe('종류 이름표', () => {
  it('베이스가 하나도 없는 종류는 넣지 않는다 (어쌔신 망토는 게임 데이터에 이름만 있음)', () => {
    const used = new Set(catalog.data.bases.flatMap((b) => catalog.typeChain(b.type)));
    expect(Object.keys(TYPE_LABELS_KO).filter((code) => !used.has(code))).toEqual([]);
    for (const q of ['망토', '어쌔신', 'cloak']) expect(searchItems(catalog, q).filter((r) => r.kind === 'type'), q).toEqual([]);
  });
});
