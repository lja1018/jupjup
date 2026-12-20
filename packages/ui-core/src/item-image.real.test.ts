import type { TypeNote } from '@jupjup/core';
import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { imageSize } from './card-style';
import type { Card } from './layout';

const catalog = bundledCatalog();
const screen = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' });
const imageOf = (c: Card | undefined) => c?.blocks.flatMap((b) => (b.kind === 'image' ? b.images.map((x) => x.id + (x.tint ? `:${x.tint.key}` : '')) : [])).join();
/** 묶음 하나의 카드 그림 (같으면 하나로) */
const images = (query: string, key: string) => {
  const g = screen(query).groups.find((x) => x.key === key)!;
  return [...new Set([...g.items.map((x) => imageOf(x.card)), ...(g.empty ? [imageOf(g.empty.card)] : [])])];
};
const numbered = (id: string, n: number) => Array.from({ length: n }, (_, i) => `${id}${i + 1}`).join();

describe('카드의 아이템 그림', () => {
  it('세트·유니크는 전용 그림 (이름으로 찾아도, 종류로 찾아도)', () => {
    expect(images('샤코', 'base:uap:unique:Harlequin Crest')).toEqual(['armor-helmet-cap_hat:cgrn8']);
    expect(images('애니', 'base:cm1:unique:Annihilus')).toEqual(['misc-quest-mephisto_soul_stone']);
    expect(images('부적', 'type:scha:unique')).toEqual(['misc-quest-mephisto_soul_stone']);
  });

  it('베이스가 정해졌으면 베이스 그림, 기준 없는 카드도', () => {
    expect(images('모너크', 'base:uit:magic')).toEqual(['armor-shield-kite_shield']);
    expect(images('세트 벨트', 'base:mbl:set')).toEqual([catalog.data.itemImages!.bases.mbl]);
  });

  it('반지·목걸이·부적·주얼은 나올 수 있는 모습 전부', () => {
    expect(images('반지', 'type:ring:rare')).toEqual([numbered('misc-ring-ring', 5)]);
    expect(images('목걸이', 'type:amul:magic')).toEqual([numbered('misc-amulet-amulet', 3)]);
    expect(images('주얼', 'type:jewl:magic')).toEqual([numbered('misc-gem-perfect_diamond', 6)]);
    expect(images('거대 부적', 'type:lcha:magic')).toEqual([numbered('misc-charm-charm_large', 3)]);
    // 전용 그림이 없는 유니크도 모습이 무작위
    expect(images('마라', "base:amu:unique:Mara's Kaleidoscope")).toEqual([numbered('misc-amulet-amulet', 3)]);
  });

  it('파괴참 조합법은 거대 부적 모습, 6종이 저마다 다른 색', () => {
    const six = screen('파괴참').groups[0]!.items.map((x) => imageOf(x.card)!);
    expect(new Set(six).size).toBe(6);
    expect(imageOf(screen('냉파참').groups[0]!.items[0]!.card)).toBe([1, 2, 3].map((n) => `misc-charm-charm_large${n}:lblu8`).join());
  });

  it('매직은 필수 접사가 바꾸는 색으로: 접미사 색이 먼저, 정해지지 않으면 원래 색', () => {
    const tint = (query: string, title: string) => imageOf(screen(query).groups.flatMap((g) => g.items).find((x) => [x.title, x.subtitle].join(' ').startsWith(title))!.card)!.split(':')[1];
    expect(tint('매직 수웨이야', '버프 어쌔신 기술 2')).toBe('cgrn2');
    expect(tint('매직 수웨이야', 'PK 어쌔신 기술 2 + 공속 40')).toBe('dyel2');
    // 3함성 검은 고를 수 있는 옵션마다 색이 다르다
    expect(tint('매직 콜블', '함성 3')).toBeUndefined();
    // 색을 안 입히는 베이스
    expect(tint('매직 목걸이', '인챈 소서')).toBeUndefined();
  });

  it('에테리얼: 규칙이 요구하거나 검색어에 에테를 썼을 때. 반지는 에테가 없다', () => {
    const eth = (query: string, quality: string) => {
      const g = screen(query).groups.find((x) => x.key.endsWith(quality))!;
      return [...g.items.map((x) => x.card), g.empty?.card].flatMap((c) => c?.blocks ?? []).flatMap((b) => (b.kind === 'image' ? [!!b.ethereal] : []));
    };
    expect(eth('유니크 갑옷', ':unique')).toEqual([true]);
    expect(new Set(eth('에테 콜블', ':rare'))).toEqual(new Set([true]));
    expect(new Set(eth('모너크', ':magic'))).toEqual(new Set([false]));
    expect(new Set(eth('에테 반지', ':rare'))).toEqual(new Set([false]));
  });

  it('그림은 맨 위. 비교표·룬워드·종류만 정해진 카드에는 없다', () => {
    const ring = screen('레어 반지').groups[0]!;
    expect(ring.items[0]!.card!.blocks[0]!.kind).toBe('image');
    expect(imageOf(ring.compare!.card)).toBe('');
    expect(images('수수 아칸', 'runewords')).toEqual(['']);
    expect(images('매직 단검', 'type:knif:magic')).toEqual(['']);
  });

  it('높이는 96 까지, 한 칸은 49', () => {
    expect(imageSize({ id: '', w: 1, h: 1 })).toEqual({ width: 49, height: 49 });
    expect(imageSize({ id: '', w: 2, h: 4 })).toEqual({ width: 48, height: 96 });
  });
});
