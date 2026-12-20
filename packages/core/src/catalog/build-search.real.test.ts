import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { storedRules } from '../rules/load-rules.test-helper';
import { quickAppraise } from './quick';

const catalog = bundledCatalog();
const search = (q: string) => quickAppraise(catalog, storedRules, q);
const shape = (q: string) => search(q).groups.map((g) => `${g.item.code}/${g.quality}`);

describe('빌드 이름 검색', () => {
  it('용도(use)에 적힌 규칙이 먼저, 참고(note)에 적힌 규칙이 뒤', () => {
    const { groups } = search('질딘');
    expect(shape('질딘').slice(0, 3)).toEqual(['scep/normal', 'tors/rare', 'helm/rare']);
    expect(shape('질딘')).toEqual(expect.arrayContaining(['circ/rare', 'ashd/normal', 'ashd/superior', 'ashd/unique']));
    for (const h of groups.flatMap((g) => g.hits)) expect(`${h.rule.use} ${h.rule.note}`).toContain('질딘');
  });
  it('참고에만 적힌 이름도 찾고, 종류·등급을 붙이면 좁힌다', () => {
    expect(shape('조폭넥').sort()).toEqual(['boot/unique', 'head/unique']);
    expect(shape('조폭넥 부츠')).toEqual(['boot/unique']);
    expect(shape('삥밥').sort()).toEqual(['belt/crafted', 'boot/crafted']);
    expect(shape('레어 질딘').every((s) => s.endsWith('/rare'))).toBe(true);
  });
  it('빌드 이름이 아닌 말로는 참고를 찾지 않는다', () => {
    for (const q of ['국민', '골드랩이', '스턴락']) expect(search(q).groups, q).toEqual([]);
  });
  it('어느 규칙에도 적히지 않은 빌드는 결과가 없다', () => {
    for (const q of ['휠바바', '곰소서', '신뢰마']) {
      if (!storedRules.some((r) => JSON.stringify(r).includes(q))) expect(search(q).groups, q).toEqual([]);
    }
  });
});
