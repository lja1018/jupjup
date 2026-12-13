import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '../bundled';
import { defensePerLevel, runewordArmorBases, runewordDefense, superiorDefenseRange, uniqueCanBeEthereal, uniqueCanBeUpgraded, type RunewordDefenseOptions } from './defense';
import { uniqueDefense, uniqueStats } from './uniques';

const catalog = bundledCatalog();
const unique = (key: string) => catalog.data.uniques!.find((u) => u.name.en === key)!;
const runeword = (en: string) => catalog.data.runewords!.find((r) => r.name.en === en)!;
const base = (en: string) => catalog.data.bases.find((b) => b.name.en === en)!;
const range = (rw: string, b: string, opts?: RunewordDefenseOptions) => {
  const d = runewordDefense(catalog, runeword(rw), base(b), opts)!;
  return [d.min, d.max];
};

describe('세트·유니크', () => {
  it('자카룸의 전령 에테 + 업글 867 (사용자 수치)', () => {
    expect(uniqueDefense(catalog, unique('Herald of Zakarum'), { upgraded: true, ethereal: true })!.max).toBe(867);
  });

  it.each([
    ['Herald of Zakarum', true],
    ['Stormshield', false], // 파괴 불가
    ["Tyrael's Might", false],
    ["Trang-Oul's Claws", false], // 세트
  ])('%s 에테 가능: %s', (key, ok) => {
    expect(uniqueCanBeEthereal(catalog, unique(key))).toBe(ok);
  });

  it('이미 엘리트면 업글이 없다', () => {
    expect(uniqueCanBeUpgraded(catalog, unique('Herald of Zakarum'))).toBe(true);
    expect(uniqueCanBeUpgraded(catalog, unique('Harlequin Crest'))).toBe(false);
  });

  it('레벨당 방어력은 계수만', () => {
    expect(defensePerLevel(catalog, uniqueStats(catalog, unique('Stormshield')))).toBe(3.75);
    expect(defensePerLevel(catalog, uniqueStats(catalog, unique('Harlequin Crest')))).toBeUndefined();
  });
});

describe('룬워드 (세이크리드 아머 487~600)', () => {
  it('풀 룬 방상 30 이 더해진다', () => {
    expect(range('Stone', 'Sacred Armor')).toEqual([2100, 2340]); // 600 × 3.5 ~ 3.9
    expect(range('Gloom', 'Sacred Armor')).toEqual([1800, 2160]); // 600 × 3.0 ~ 3.6
  });

  it('엘 룬 방어 15 가 더해진다', () => {
    expect(range('Fortitude', 'Sacred Armor')).toEqual([1815, 1815]); // 600 × 3 + 15
    expect(range('Fortitude', 'Sacred Armor', { baseDefense: 487 })).toEqual([1476, 1476]);
  });

  it('네프·룬워드의 원거리 방어는 안 들어간다', () => {
    expect(range('Smoke', 'Sacred Armor')).toEqual([1050, 1050]); // 600 × 1.75
  });

  it('방상 없이 추가 방어만: 굴림 범위가 그대로 결과 범위', () => {
    expect(range('Enigma', 'Sacred Armor')).toEqual([1350, 1375]);
  });

  it('에테: 베이스에 먼저 × 1.5 (내림)', () => {
    expect(range('Fortitude', 'Sacred Armor', { ethereal: true })).toEqual([2715, 2715]); // 900 × 3 + 15
    const d = runewordDefense(catalog, runeword('Fortitude'), base('Sacred Armor'), { ethereal: true })!;
    expect(d.baseRange).toEqual({ min: 730, max: 900 }); // 487 × 1.5 = 730.5
    // 넣는 값은 게임에 보이는 값이라 다시 × 1.5 하지 않는다
    expect(range('Fortitude', 'Sacred Armor', { ethereal: true, baseDefense: 730 })).toEqual([2205, 2205]);
  });

  it('상급: 최대 + 1 고정, 방상은 더한다', () => {
    expect(range('Fortitude', 'Sacred Armor', { superior: 15 })).toEqual([1908, 1908]); // 601 × 3.15 = 1893.15 + 15
    expect(range('Fortitude', 'Sacred Armor', { superior: 15, ethereal: true })).toEqual([2853, 2853]); // 901 × 3.15 = 2838.15 + 15
    expect(range('Enigma', 'Sacred Armor', { superior: 15, baseDefense: 487 })).toEqual([1441, 1466]); // 601 × 1.15 = 691.15
    expect(superiorDefenseRange(catalog)).toEqual({ min: 5, max: 15 });
  });

  it('방패', () => {
    expect(range('Sanctuary', 'Monarch')).toEqual([340, 384]); // 148 × 2.3 ~ 2.6
  });
});

describe('룬워드 베이스', () => {
  const codes = (en: string) => runewordArmorBases(catalog, runeword(en)).map((b) => b.name.en);

  it('종류와 소켓 수가 맞는 방어구만', () => {
    expect(codes('Fortitude')).toContain('Archon Plate');
    expect(codes('Fortitude')).not.toContain('Mage Plate'); // 3소켓
    expect(codes('Enigma')).toContain('Mage Plate');
    expect(runewordArmorBases(catalog, runeword('Exile')).every((b) => b.type === 'ashd')).toBe(true);
    expect(codes('Dream')).toEqual(expect.arrayContaining(['Monarch', 'Corona', 'Diadem']));
    expect(codes('Dream')).not.toContain('Shako'); // 2소켓
  });

  it('무기에만 들어가면 없다 (잎새)', () => {
    expect(codes('Leaf')).toEqual([]);
  });

  it('방어구에 들어가는 룬워드는 모두 계산된다', () => {
    for (const rw of catalog.data.runewords!) {
      for (const b of runewordArmorBases(catalog, rw)) {
        const d = runewordDefense(catalog, rw, b)!;
        expect(d.min, `${rw.name.en} ${b.name.en}`).toBeGreaterThanOrEqual(b.armor!.maxAc);
        expect(d.max).toBeGreaterThanOrEqual(d.min);
      }
    }
    expect(catalog.data.runes).toHaveLength(33);
  });
});
