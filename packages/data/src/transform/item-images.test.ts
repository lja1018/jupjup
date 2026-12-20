import { readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import linked from '../../game/3.4.95032/item-images.json' with { type: 'json' };
import type { ItemBaseRecord, UniqueItemRecord } from '../schema.ts';
import { createContext } from './context.ts';
import { transformItemImages } from './item-images.ts';

const base = (code: string, category: string, extra: Partial<ItemBaseRecord> = {}) => ({ code, category, name: { ko: '', en: code }, spawnable: true, ...extra }) as ItemBaseRecord;
const item = (id: string, kind: 'unique' | 'set', key: string, baseCode: string, spawnable = true) => ({ id, kind, key, baseCode, spawnable }) as UniqueItemRecord;
const same = (asset: string) => ({ normal: asset, uber: asset, ultra: asset });
const size = { width: 196, height: 294 };

const ctx = createContext(new Map() as never);
const range = { hue: [0.05, 0.06], saturation: [0.5, 0.501], value: [0.585, 0.415] };
const green = '{ "comment": "ITRANSFORM_CRYSTALGREEN cgrn", "hsvTransform": [ 0.25, 1.0, 0.3, 0.0 ], "tintTransform": [ 0.0, 1.0, 0.0, 0.3 ], }';
const raw = {
    layout: `{ // 주석
      "children": [ { "type": "Other" }, { "type": "SpriteColoringHelper", "fields": {
        "colorRange": [ "$EmptyColorRange", ${JSON.stringify(range)}, ],
        "colorTransform": [ ${green} ],
        "colorRangeOverride": [ [ "data/hd/global/ui/items/armor/helmet/a", ${JSON.stringify(range)} ], [ "data/hd/global/ui/items/armor/helmet/unused", ${JSON.stringify(range)} ] ],
        "colorTransformOverride": [ [ "data/hd/global/ui/items/armor/helmet/b", "cgrn", ${green} ] ]
      } } ] }`,
    items: JSON.stringify([{ cap: { asset: 'helmet/cap' } }, { '9cp': { asset: 'helmet/cap' } }, { jew: { asset: 'gem/perfect_diamond' } }, { hp1: { asset: 'potion/hp' } }, { bad: { asset: 'helmet/none' } }, { off: { asset: 'helmet/cap' } }]),
    uniques: JSON.stringify([{ biggins: { normal: 'helmet/a', uber: 'helmet/b', ultra: 'helmet/a' } }, { guardians_light: same('../misc/body_part/light') }]),
    sets: JSON.stringify([{ mc_auleys_paragon: same('helmet/paragon') }]),
    sprites: Object.fromEntries(['armor/helmet/cap', 'armor/helmet/a', 'armor/helmet/b', 'armor/helmet/paragon', 'misc/gem/perfect_diamond', 'misc/gem/perfect_diamond1', 'misc/gem/perfect_diamond2', 'misc/body_part/light', 'misc/potion/hp'].map((x) => [x, size])),
};
const out = transformItemImages(
  raw,
  [base('cap', 'armor', { tier: 'normal' }), base('9cp', 'armor', { tier: 'exceptional' }), base('jew', 'misc'), base('hp1', 'misc'), base('bad', 'armor'), base('off', 'armor', { spawnable: false })],
  [item('u1', 'unique', 'Biggins', 'cap'), item('u2', 'unique', 'Biggins', '9cp'), item('u3', 'unique', 'PreCrafted Rupture', 'cap'), item('u4', 'unique', "Guardian's Light", 'jew'), item('u5', 'unique', 'Biggins', 'cap', false), item('s1', 'set', "McAuley's Paragon", 'cap')],
  ctx,
);

describe('아이템 그림 연결', () => {
  it('베이스: 카드가 나오는 것만', () => {
    expect(out.bases).toEqual({ cap: 'armor-helmet-cap', '9cp': 'armor-helmet-cap', jew: 'misc-gem-perfect_diamond' });
    expect(out.images['armor-helmet-cap']).toEqual({ w: 2, h: 3 });
  });

  it('세트·유니크: 베이스 등급에 맞는 전용 그림, 없으면 베이스 그림', () => {
    expect(out.uniques).toEqual({ u1: 'armor-helmet-a', u2: 'armor-helmet-b', u3: 'armor-helmet-cap', u4: 'misc-body_part-light', s1: 'armor-helmet-paragon' });
  });

  it('모습이 여러 가지면 번호 그림만 담는다 (주얼의 대표 그림은 다이아몬드라 쓰지 않는다)', () => {
    expect(out.variants).toEqual({ 'misc-gem-perfect_diamond': ['misc-gem-perfect_diamond1', 'misc-gem-perfect_diamond2'] });
    expect(Object.keys(out.images)).not.toContain('misc-gem-perfect_diamond');
  });

  it('색 값: 쓰는 분류와, 앱에 넣는 그림의 예외만 (주석·끝 쉼표가 있는 JSON)', () => {
    const t = { hsv: [0.25, 1, 0.3], tint: [0, 1, 0, 0.3] };
    expect(out.coloring).toEqual({ ranges: { 1: range }, colors: { cgrn: t }, rangeOverrides: { 'armor-helmet-a': range }, colorOverrides: { 'armor-helmet-b': { cgrn: t } } });
  });

  it('쓰는 그림만 담고, 못 찾은 그림은 경고', () => {
    expect(Object.keys(out.images)).not.toContain('misc-potion-hp');
    expect(ctx.warnings).toEqual(['itemImages: 베이스 bad(bad) 의 그림 없음']);
  });
});

// 그림을 뺀 저장소에서는 검사할 것이 없다
const files = readdirSync(new URL('../../images/', import.meta.url)).filter((f) => f.endsWith('.png'));
it.skipIf(!files.length)('커밋한 그림 파일과 연결된 그림이 정확히 맞는다', () => {
  expect(files.map((f) => f.slice(0, -'.png'.length)).sort()).toEqual(Object.keys(linked.images).sort());
});
