import { describe, expect, it } from 'vitest';
import { buildStringTable, cleanName, parseStringFile } from './strings.ts';

describe('parseStringFile', () => {
  it('parses a D2R strings array with BOM and drops malformed entries', () => {
    const entries = parseStringFile(
      '﻿[{"id":1,"Key":"jew","enUS":"Jewel","koKR":"주얼"},{"id":2}]',
    );
    expect(entries).toHaveLength(1);
    expect(entries[0]!.Key).toBe('jew');
  });

  it('rejects non-array JSON', () => {
    expect(() => parseStringFile('{}')).toThrow();
  });
});

describe('buildStringTable', () => {
  it('maps koKR/enUS and lets later files override earlier ones', () => {
    const table = buildStringTable([
      { name: 'a', entries: [{ id: 1, Key: 'k', enUS: 'A', koKR: '가' }] },
      { name: 'b', entries: [{ id: 2, Key: 'k', enUS: 'B' }, { id: 3, Key: 'z', enUS: 'Z', koKR: '지' }] },
    ]);
    expect(table.get('k')).toEqual({ ko: '', en: 'B' });
    expect(table.overridden).toEqual([{ key: 'k', from: 'a', to: 'b' }]);
    expect(table.entries().map(([k]) => k)).toEqual(['k', 'z']);
  });
});

describe('cleanName', () => {
  it('removes color codes and gender tags', () => {
    expect(cleanName('ÿc3스몰 참')).toBe('스몰 참');
    expect(cleanName('[fs]Gürtel')).toBe('Gürtel');
  });
});
