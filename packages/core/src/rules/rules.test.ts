import { describe, expect, it } from 'vitest';
import { parseRules } from './schema';

const ok = {
  id: 'r1',
  target: { types: ['jewl'], qualities: ['magic'] },
  wanted: [{ stat: 'item_fasterattackrate', min: 15 }],
  tier: 'A',
};

describe('parseRules', () => {
  it('accepts valid rules', () => {
    expect(parseRules([ok])).toEqual({ ok: true, rules: [ok] });
    expect(parseRules([])).toEqual({ ok: true, rules: [] });
  });

  it('reports path-qualified errors', () => {
    const r = parseRules([
      { ...ok, id: 'Bad Id', tier: 'Z' },
      { ...ok, wanted: [{ stat: 'x', min: 5, max: 1 }] },
      { ...ok, target: { qualities: ['magic'] } },
      { ...ok, wanted: [] },
      { ...ok, extra: 1 },
    ]);
    expect(r.ok).toBe(false);
    const errors = r.ok ? [] : r.errors;
    expect(errors).toEqual(
      expect.arrayContaining([
        '0.id: id 는 소문자/숫자/하이픈',
        expect.stringMatching(/^0\.tier:/),
        '1.wanted.0.min: min 이 max 보다 큼',
        '2.target: slots 또는 types 중 하나는 있어야 함',
        '3.wanted: 조건이 하나 이상 필요 (옵션·방어력·소켓 중)',
        expect.stringMatching(/^4: .*extra/),
      ]),
    );
  });

  it('아이템 이름이 정해진 세트·유니크는 조건 없이도 된다', () => {
    const target = { types: ['helm'], qualities: ['unique'], items: ['Harlequin Crest'] };
    expect(parseRules([{ ...ok, target, wanted: [] }]).ok).toBe(true);
  });

  it('rejects duplicate ids and non-arrays', () => {
    expect(parseRules([ok, ok])).toEqual({ ok: false, errors: ['1.id: id 중복: r1'] });
    expect(parseRules({}).ok).toBe(false);
  });
});
