import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { storedRules } from '../rules/load-rules.test-helper';
import { searchAppraise } from './appraise-search';
import { quickAppraise } from './quick';

const catalog = bundledCatalog();
const search = (q: string) => quickAppraise(catalog, storedRules, q);
const shape = (q: string) => search(q).groups.map((g) => [g.item.code, g.quality, g.hits.map((h) => h.rule.id)]);
const trees = (q: string) =>
  [...new Set(search(q).groups.flatMap((g) => g.hits.flatMap((h) => h.rule.wanted.filter((w) => w.stat === 'item_addskill_tab').map((w) => w.param))))];

describe('기술 부적 검색', () => {
  it.each([
    ['자벨참', 2], ['보우참', 0], ['패시브참', 1],
    ['번개참', 4], ['냉기참', 5], ['화염참', 3],
    ['본참', 7], ['독뼈참', 7], ['저주참', 6],
    ['함성참', 14], ['변신참', 16], ['엘리참', 17], ['원소참', 17],
    ['덫참', 18], ['트랩참', 18], ['무술참', 20],
  ] as const)('%s → 거대 부적의 그 기술 트리 규칙', (q, tree) => {
    const { groups } = search(q);
    expect(groups.map((g) => `${g.item.code}/${g.quality}`)).toEqual(['lcha/magic']);
    expect(groups[0]!.hits).toHaveLength(3); // 피 · 삥 · 달려 + 기술 트리 (규칙에 있는 조합 그대로)
    expect(trees(q)).toEqual([tree]);
  });

  it('소환참 · 전투참 → 두 직업을 구분해서 둘 다', () => {
    const uses = (q: string) => [...new Set(search(q).groups.flatMap((g) => g.hits.map((h) => h.rule.use)))];
    expect(trees('소환참')).toEqual([8, 15]);
    expect(uses('소환참')).toEqual(['네크 소환', '드루 소환']);
    expect(trees('전투참')).toEqual([9, 12]);
    expect(uses('전투참')).toEqual(['팔라 전투', '바바 전투']);
    // 부적이 아니면 이 뜻으로 읽지 않는다
    for (const q of ['전투 목걸이', '독 목걸이', '소환 완드', '본 목걸이']) expect(search(q).groups, q).toEqual([]);
  });

  it('독참 → 네크 기술이 아니라 독 피해 부적 (사용자 2026-12-19)', () => {
    const hits = search('독참').groups.flatMap((g) => g.hits);
    expect(hits.length).toBeGreaterThan(0);
    expect(hits.every((h) => h.rule.wanted.some((w) => w.stat === 'poisonmaxdam'))).toBe(true);
    expect(shape('독참')).toEqual(shape('독뎀참'));
  });

  it('쓰지 않는 말: 라팅참 · 전참 (사용자 2026-12-19)', () => {
    for (const q of ['라팅참', '전참']) expect(search(q).groups, q).toEqual([]);
  });

  it('스킬참 → 트리를 정하지 않은 규칙 그대로', () => {
    expect(shape('스킬참')).toEqual([['lcha', 'magic', ['lcha-life~1.9', 'lcha-gold~1.9', 'lcha-frw~1.8']]]);
    expect(trees('스킬참')).toEqual([undefined]);
  });

  it('종류를 다르게 쓰거나 어순이 반대여도 같다', () => {
    for (const q of ['함성 참', '참 함성', '함성 그참', '그참 함성', '함성 거대 부적', '매직 함성참']) expect(shape(q), q).toEqual(shape('함성참'));
    for (const q of ['스킬 그참', '그참 스킬']) expect(shape(q), q).toEqual(shape('스킬참'));
    expect(shape('피 함성 그참')).toEqual([['lcha', 'magic', ['lcha-life~1.9@tab14']]]);
  });

  it('기술이 붙지 않는 부적은 나오지 않는다', () => {
    expect(search('함성 스몰참').groups).toEqual([]);
    expect(search('스킬 라지참').groups).toEqual([]);
  });

  it('부적을 쓰지 않으면 거대 부적 규칙은 섞이지 않는다', () => {
    for (const q of ['함성', '엘리', '투창', '덫', '자벨', '트랩', '스킬', '번개', '변신', '보우', '원소']) expect(search(q).groups.filter((g) => g.item.code === 'lcha'), q).toEqual([]);
    expect(search('스킬 목걸이').groups.flatMap((g) => g.hits).every((h) => h.rule.wanted.some((w) => w.stat === 'item_addclassskills'))).toBe(true);
  });

  it('바로 결과가 나온다 (제안이 아니라)', () => {
    for (const q of ['스킬참', '독참', '변신참', '보우참', '소환참', '전투참']) expect(searchAppraise(catalog, storedRules, q).notFound, q).toBe(false);
  });
});
