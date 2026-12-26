import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { dropScreen, INITIAL_DROP_STATE, oddsText, rollState, type DropState } from './drop-screen';

const catalog = bundledCatalog();
const screen = (s: DropState) => dropScreen(catalog, s, 'ko');
const pick = (input: string) => screen({ ...INITIAL_DROP_STATE, input }).groups[0]!.items[0]!.next!;
const option = (s: DropState, id: string, value: string) => screen(s).choices.find((c) => c.id === id)!.options.find((o) => o.id === value)!.next;

describe('드롭 화면', () => {
  it('몬스터: 액트별로 모두, 이름·초성·영문·지역으로 찾기', () => {
    const all = screen(INITIAL_DROP_STATE);
    expect(all.groups.map((g) => g.title)).toEqual(['액트 1', '액트 2', '액트 3', '액트 4', '액트 5']);
    for (const q of ['메피', 'ㅁㅍㅅㅌ', 'mephisto']) expect(pick(q)).toMatchObject({ monster: 'mephisto' });
    expect(screen({ ...INITIAL_DROP_STATE, input: '트라빈칼' }).groups[0]!.items).toHaveLength(3);
    expect(screen({ ...INITIAL_DROP_STATE, input: '없는몬스터' }).empty).toBeDefined();
  });

  it('조건: 첫 처치는 표가 다른 보스만, 근처 파티원은 2인부터', () => {
    const ids = (s: DropState) => screen(s).choices.map((c) => c.id);
    expect(ids(pick('메피스토'))).toEqual(['difficulty', 'quest', 'players']);
    expect(ids(pick('안다리엘'))).toEqual(['difficulty', 'players']);
    let s = option(pick('안다리엘'), 'players', '8');
    s = option(s, 'party', '7');
    expect(screen(s).summary).toBe('지옥 · 매찬 0% · 8인 (근처 파티원 7)');
    // 인원을 줄이면 파티원도 줄어든다
    expect(screen(option(s, 'players', '3')).summary).toBe('지옥 · 매찬 0% · 3인 (근처 파티원 2)');
  });

  it('매찬: 입력 칸의 숫자, 잘못 쓰면 굴릴 수 없다', () => {
    const s = pick('메피스토');
    expect(screen({ ...s, input: '300' }).summary).toContain('매찬 300%');
    const bad = { ...s, input: '삼백' };
    expect(screen(bad)).toMatchObject({ error: expect.any(String), rolls: [] });
    expect(rollState(bad, 10, 1)).toBe(bad);
  });

  it('결과: 나온 것(개수 + 확률) → 안 나온 것, 별칭 검색, 돌아가도 매찬 유지', () => {
    const s = rollState({ ...pick('메피스토'), input: '300' }, 1000, 1);
    const r = screen(s);
    expect(r.groups[0]!.items.find((x) => x.key !== 'plain')).toMatchObject({ count: expect.stringMatching(/개$/), odds: expect.stringMatching(/마리/) });
    expect(r.groups[0]!.items.at(-1)).toMatchObject({ title: '그 외', subtitle: expect.stringContaining('레어') });
    expect(r.groups[1]!.items.length).toBeLessThanOrEqual(100);
    const shako = screen({ ...s, input: '샤코' }).groups.flatMap((g) => g.items);
    expect(shako).toHaveLength(1);
    expect(shako[0]).toMatchObject({ title: '할리퀸 관모', odds: '754마리에 1개 (0.13%)' });
    expect(screen(r.back!.next).summary).toBe(r.summary);
    expect(screen(s)).toEqual(r);
  });

  it('확률 문구', () => {
    expect([1.234, 0.5, 0.2, 0.0123, 1 / 395826].map(oddsText)).toEqual(['마리당 1.2개', '마리당 0.5개', '5마리에 1개 (20%)', '81마리에 1개 (1.2%)', '395,826마리에 1개 (0.00025%)']);
  });
});
