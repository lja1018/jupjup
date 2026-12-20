import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import { appraiseScreen } from './appraise-screen';
import type { ResultItem, Row } from './layout';

const catalog = bundledCatalog();
const screen = (query: string, mode: 'ko' | 'both' | 'en' = 'ko') => appraiseScreen(catalog, { query, rules: userRules, notes: [], mode });
const sunders = (query: string, mode?: 'ko' | 'both' | 'en') => screen(query, mode).groups.find((g) => g.key === 'sunders')?.items ?? [];
const materials = (x: ResultItem) => x.detail.find((s) => s.role === 'materials')!.rows[0]!.tags!.map((y) => y.text);
const options = (x: ResultItem): Row[] => x.detail.find((s) => s.role === 'fixed')!.rows;

describe('sunder charms (real data)', () => {
  it.each([
    ['추위의 파열', ['룸 룬', '최상급 사파이어', '동부 세계석 조각']],
    ['불길의 균열', ['이오 룬', '최상급 루비', '깊은 세계석 조각']],
    ['천상의 틈', ['팔 룬', '최상급 토파즈', '남부 세계석 조각']],
    ['부패의 분열', ['코 룬', '최상급 에메랄드', '서부 세계석 조각']],
    ['뼈의 분쇄', ['풀 룬', '최상급 자수정', '북부 세계석 조각']],
    ['칠흑의 천공', ['말 룬', '최상급 다이아몬드', '남부 세계석 조각', '깊은 세계석 조각', '북부 세계석 조각']],
  ])('%s: materials', (name, rest) => {
    const [x, latent, ...more] = sunders(name);
    expect(more).toEqual([]);
    expect(x!.title).toBe(`새로워진 ${name}`);
    expect(latent!.title).toBe(`잠복하는 ${name}`);
    expect(latent!.detail.some((s) => s.role === 'materials')).toBe(false);
    expect(materials(x!)).toEqual([`잠복하는 ${name}`, ...rest]);
  });

  it('options: fixed penalty + five "one of" groups on the renewed charm, rolled penalty on the latent one', () => {
    const [x, latent] = sunders('냉파참');
    const renewed = options(x!);
    expect(renewed.filter((r) => !r.children).map((r) => r.text)).toEqual(['괴물의 냉기 면역이 파괴됨', '냉기 저항 -70%']);
    const groups = renewed.filter((r) => r.children).map((r) => r.children!.map((c) => c.text));
    expect(groups).toHaveLength(5);
    expect(groups).toContainEqual(['냉기 기술 피해 +5~15%', '적의 냉기 저항 -5~10%']);
    expect(options(latent!).map((r) => r.text)).toEqual(['괴물의 냉기 면역이 파괴됨', '냉기 저항 -90~-70%']);
  });

  it('뼈의 분쇄: "increased" wording has no minus sign', () => {
    const [x, latent] = sunders('뼈의 분쇄');
    expect(options(x!).map((r) => r.text)).toContain('받는 물리 피해 10% 증가');
    expect(options(latent!).map((r) => r.text)).toContain('받는 물리 피해 10~20% 증가');
  });

  it.each([['파괴참', 12], ['유니크 파괴참', 12], ['ㅍㄱㅊ', 12], ['새로워진', 6], ['잠복하는', 6]] as const)('%s → all six (both sides unless one is named), nothing else', (q, n) => {
    const s = screen(q);
    expect(s.groups).toHaveLength(1);
    expect(s.groups[0]!.items).toHaveLength(n);
  });

  it.each(['새로워진 추위의 파열', '잠복하는 추위의 파열', 'Latent Cold Rupture'])('%s → that side only', (q) => {
    expect(screen(q).groups.map((g) => g.items.map((i) => i.title))).toEqual([[q.replace('Latent Cold Rupture', '잠복하는 추위의 파열')]]);
  });

  it.each([
    ['냉파참', '추위의 파열'],
    ['콜드 파괴참', '추위의 파열'],
    ['파괴참 콜드', '추위의 파열'],
    ['Cold Rupture', '추위의 파열'],
    ['파이어 파괴참', '불길의 균열'],
    ['화염 파괴참', '불길의 균열'],
    ['번파참', '천상의 틈'],
    ['라이트닝 파괴참', '천상의 틈'],
    ['독파참', '부패의 분열'],
    ['포이즌 파괴참', '부패의 분열'],
    ['물파참', '뼈의 분쇄'],
    ['물리 파괴참', '뼈의 분쇄'],
    ['마파참', '칠흑의 천공'],
    ['매직 파괴참', '칠흑의 천공'],
  ])('%s → both sides of %s only', (q, name) => {
    const s = screen(q);
    expect(s.groups.map((g) => g.items.map((i) => i.title))).toEqual([[`새로워진 ${name}`, `잠복하는 ${name}`]]);
  });

  it.each(['파이어', '매직', '독참', '거대 부적', '파괴', '룸'])('%s: other searches do not pull them in', (q) => {
    expect(sunders(q)).toEqual([]);
  });

  it('partial name match goes after the other results', () => {
    expect(screen('칠흑').groups.map((g) => g.key).at(-1)).toBe('sunders');
    expect(screen('칠흑').groups.length).toBeGreaterThan(1);
  });

  it.each(['ko', 'both', 'en'] as const)('%s: no raw codes', (mode) => {
    for (const x of sunders('파괴참', mode)) expect(JSON.stringify(x.detail)).not.toMatch(/\b(r\d\d|gp[a-z]|xa\d|undefined|PreCrafted)\b|Affix/);
  });
});
