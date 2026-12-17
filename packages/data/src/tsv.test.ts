import { describe, expect, it } from 'vitest';
import { isSeparatorRow, numbered, optInt, parseTsv } from './tsv.ts';

describe('parseTsv', () => {
  it('strips BOM, handles CRLF, lowercases keys, skips blank lines', () => {
    const t = parseTsv('﻿Name\tLevel\r\nRuby\t3\r\n\r\nJade\t\r\n');
    expect(t.headers).toEqual(['Name', 'Level']);
    expect(t.keys).toEqual(['name', 'level']);
    expect(t.rows).toEqual([
      { name: 'Ruby', level: '3' },
      { name: 'Jade', level: '' },
    ]);
  });

  it('pads short rows and disambiguates duplicate headers', () => {
    const t = parseTsv('a\tb\tA\n1\n');
    expect(t.keys).toEqual(['a', 'b', 'a#2']);
    expect(t.rows[0]).toEqual({ a: '1', b: '', 'a#2': '' });
  });

  it('unwraps cells quoted as a whole (Excel style), keeping inner quotes', () => {
    const t = parseTsv('a\tb\tc\td\n"110, Previously Ladder Only"\t"x ""y"" z"\tmin(1,2)\t"\n');
    expect(t.rows[0]).toEqual({ a: '110, Previously Ladder Only', b: 'x "y" z', c: 'min(1,2)', d: '"' });
  });

  it('returns an empty table for empty input', () => {
    expect(parseTsv('').rows).toEqual([]);
  });
});

describe('cell helpers', () => {
  const t = parseTsv('name\titype2\titype1\titype10\tx\nfoo\tb\ta\tc\tnope\nExpansion\n');
  const row = t.rows[0]!;

  it('numbered() collects numbered columns in numeric order, skipping blanks', () => {
    expect(numbered(t, row, /^itype(\d+)$/)).toEqual(['a', 'b', 'c']);
  });

  it('optInt() returns undefined for blank or non-numeric', () => {
    expect(optInt(row, 'x')).toBeUndefined();
    expect(optInt(row, 'missing')).toBeUndefined();
  });

  it('isSeparatorRow() detects the Expansion marker', () => {
    expect(isSeparatorRow(row, 'name')).toBe(false);
    expect(isSeparatorRow(t.rows[1]!, 'name')).toBe(true);
  });
});
