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
    expect(images('매직 헤비 벨트', 'base:tbl:magic')).toEqual([catalog.data.itemImages!.bases.tbl]);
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
    // 합친 묶음: 조합마다 접두 색이 다르면 원래 색
    expect(tint('매직 수웨이야', '버프 클러')).toBeUndefined();
    expect(tint('매직 수웨이야', 'PK 어쌔신 기술 2 + 공속 40')).toBe('dyel2');
    // 3함성 검은 고를 수 있는 옵션마다 색이 다르다
    expect(tint('매직 콜블', '함성 3')).toBeUndefined();
    // 색을 안 입히는 베이스
    expect(tint('매직 목걸이', '인챈 소서')).toBeUndefined();
  });

  it('에테리얼: 검색어에 에테를 썼거나 (세트·유니크가 아니면) 규칙이 요구할 때. 반지는 에테가 없다', () => {
    const eth = (query: string, quality: string) => {
      const g = screen(query).groups.find((x) => x.key.endsWith(quality))!;
      return [...g.items.map((x) => x.card), g.empty?.card].flatMap((c) => c?.blocks ?? []).flatMap((b) => (b.kind === 'image' ? [!!b.ethereal] : []));
    };
    expect(eth('유니크 갑옷', ':unique')).toEqual([false]);
    expect(eth('에테 장대막이', ':unique:Shaftstop')).toEqual([true]);
    expect(new Set(eth('에테 콜블', ':rare'))).toEqual(new Set([true]));
    expect(new Set(eth('모너크', ':magic'))).toEqual(new Set([false]));
    expect(new Set(eth('에테 반지', ':rare'))).toEqual(new Set([false]));
  });

  it('에테가 될 수 없는 유니크: 에테 검색에서 빠지고, 이름으로 찾으면 투명하지 않게. 늘 에테인 유니크는 언제나 투명', () => {
    const uniques = (query: string) => screen(query).groups.flatMap((g) => {
      const image = (g.items[0]?.card ?? g.empty?.card)?.blocks.find((b) => b.kind === 'image');
      return g.key.includes(':unique:') ? [`${g.key.split(':')[3]}${image?.ethereal ? ' (eth)' : ''}`] : [];
    });
    expect(uniques('콜블')).toEqual(['The Grandfather']);
    expect(uniques('에테 콜블')).toEqual([]);
    expect(uniques('에테 한아비')).toEqual(['The Grandfather']);
    expect(uniques('에테 샤코')).toEqual(['Harlequin Crest (eth)']);
    expect(uniques('무형의 날붙이')).toEqual(['Ethereal Edge (eth)']);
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

  it("'다음 중 하나' 후보는 은어로 이어 쓴다: 규칙의 후보, 파괴참의 묶음마다, 무작위 옵션 유니크", () => {
    const choices = (query: string, title: string) => {
      const { groups } = screen(query);
      const blocks = (groups.flatMap((g) => g.items).find((x) => x.title === title)?.card ?? groups[0]!.empty!.card!).blocks;
      return blocks.flatMap((b) => (b.kind === 'choice' ? [b.items] : []));
    };
    const texts = (query: string, title: string) => choices(query, title).map((g) => g.map((x) => x.text));
    expect(texts('매직 다이어뎀', '3소켓')).toEqual([['민 30', '피 100', '달려 30', '삥 80']]);
    expect(texts('냉파참', '새로워진 추위의 파열')).toMatchInlineSnapshot(`
      [
        [
          "달려 5~10",
          "패힛 12~24",
          "모든 능력치 +3~8",
        ],
        [
          "냉기 기술 피해 +5~15%",
          "적의 냉기 저항 -5~10%",
        ],
        [
          "피 10~65",
          "마나 10~75",
        ],
        [
          "피해 5~10 감소",
          "마법 피해 5~10 감소",
        ],
        [
          "삥 20~55",
          "매찬 14~25",
        ],
      ]
    `);
    expect(texts('오팔맥', '오팔맥')).toMatchInlineSnapshot(`
      [
        [
          "증뎀 20~40",
          "마법 기술 피해 +3~5%",
          "화염 기술 피해 +3~5%",
          "냉기 기술 피해 +3~5%",
          "번개 기술 피해 +3~5%",
          "독 기술 피해 +3~5%",
        ],
      ]
    `);
    // 굴림 수치는 흰색, 복사는 정식 이름
    expect(choices('냉파참', '새로워진 추위의 파열')[0]![0]).toMatchObject({ copy: '달리기/걷기 속도', spans: [{ text: '달려 ', tone: 'required' }, { text: '5~10', tone: 'text' }] });
  });
});
