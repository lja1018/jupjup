import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { dropOdds } from './odds';
import { rollDrops, seededRandom } from './roll';
import { effectivePlayers, noDropWeight, type DropQuery } from './table';

const catalog = bundledCatalog();
const meph: DropQuery = { monster: 'mephisto', difficulty: 2, magicFind: 0, players: 1 };
const odds = (q: Partial<DropQuery>) => new Map(dropOdds(catalog, { ...meph, ...q }).map((x) => [x.key, x.perKill]));
const SHAKO = 'unique:Harlequin Crest';
const oneIn = (q: Partial<DropQuery>, key = SHAKO) => Math.round(1 / odds(q).get(key)!);

describe('drop odds (real data)', () => {
  // d2r.org/data/uniques/harlequin-crest 의 수치 (2026-12-26 검색 결과의 요약): 매찬 0 = 1:1780, 300 = 1:754.
  // 우리 값은 '한 번 이상 나올 확률'이 아니라 평균 개수라 0.4 쯤 작다 (1779.43, 754.06)
  it('matches a public calculator for hell Mephisto', () => {
    expect(Math.abs(1 / odds({}).get(SHAKO)! - 1780)).toBeLessThan(1);
    expect(Math.abs(1 / odds({ magicFind: 300 }).get(SHAKO)! - 754)).toBeLessThan(1);
  });
  it('quest drop and more players are better', () => {
    expect(oneIn({ quest: true })).toBeLessThan(1200);
    expect(oneIn({ players: 8 })).toBeLessThan(oneIn({}));
    expect(oneIn({ players: 8, partyNearby: 7 })).toBeLessThanOrEqual(oneIn({ players: 8 }));
  });
  it('every monster drops something in every difficulty, never more than 6 at once', () => {
    for (const m of catalog.data.drops!.monsters) {
      for (const difficulty of [0, 1, 2] as const) {
        const all = [...odds({ monster: m.id, difficulty }).values()];
        const total = all.reduce((a, b) => a + b, 0);
        expect(total, `${m.id} ${difficulty}`).toBeGreaterThan(0.5);
        expect(total, `${m.id} ${difficulty}`).toBeLessThanOrEqual(6 + 1e-9);
      }
    }
  });
  it('some uniques are out of reach for a monster', () => {
    expect(odds({}).has("unique:Tyrael's Might")).toBe(false);
    expect(odds({ monster: 'baalcrab' }).has("unique:Tyrael's Might")).toBe(true);
  });
  it("Cow King's set only from the Cow King", () => {
    const hide = "set:Cow King's Hide";
    expect(odds({ monster: 'The Cow King', difficulty: 0 }).has(hide)).toBe(true);
    expect(catalog.data.drops!.monsters.filter((m) => odds({ monster: m.id, difficulty: 0 }).has(hide)).map((m) => m.id)).toEqual(['The Cow King']);
  });
  it('hell-only charms do not drop in nightmare', () => {
    const has = (q: Partial<DropQuery>) => [...odds(q).keys()].some((k) => k.startsWith('unique:PreCrafted'));
    expect(has({ monster: 'baalcrab', difficulty: 1 })).toBe(false);
    expect(has({ monster: 'baalcrab', difficulty: 2 })).toBe(true);
  });
});

describe('players', () => {
  it('half credit for others, full for nearby party', () => {
    expect([1, 2, 3, 5, 8].map((players) => effectivePlayers({ players }))).toEqual([1, 1, 2, 3, 4]);
    expect(effectivePlayers({ players: 8, partyNearby: 7 })).toBe(8);
    expect(effectivePlayers({ players: 3, partyNearby: 7 })).toBe(3);
  });
  it('NoDrop 100 of 160 (purediablo item generation guide)', () => {
    expect([1, 2, 3, 4, 8].map((n) => noDropWeight(100, 60, n))).toEqual([100, 38, 19, 10, 1]);
  });
});

describe('rolling', () => {
  it('same seed, same result', () => {
    const roll = () => rollDrops(catalog, meph, 50, seededRandom(7));
    expect(roll()).toEqual(roll());
  });
  it.each<Partial<DropQuery>>([{ magicFind: 300 }, { monster: 'The Countess', players: 5 }, { monster: 'Pindleskin', magicFind: 100 }])('agrees with the computed odds %j', (q) => {
    const kills = 20_000;
    const rolled = new Map(rollDrops(catalog, { ...meph, ...q }, kills, seededRandom(1)).map((x) => [x.key, x.count]));
    const expected = odds(q);
    for (const key of rolled.keys()) expect(expected.has(key), key).toBe(true);
    // 평균 50개 이상 나오는 것은 표준편차 5배 안
    for (const [key, p] of expected) {
      const mean = p * kills;
      if (mean >= 50) expect(Math.abs((rolled.get(key) ?? 0) - mean), key).toBeLessThan(5 * Math.sqrt(mean) + 1);
    }
  });
});
