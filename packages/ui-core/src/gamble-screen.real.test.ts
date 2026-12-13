import { affixLevel, craftedAffixCountChances, craftFamily, craftRecipesFor, craftResultLevel, gambleItemLevels } from '@jupjup/core';
import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { gambleScreen } from './gamble-screen';

const catalog = bundledCatalog();
/** 그 종류에 실제로 붙을 수 있는 접사 */
const affixesOn = (type: string) => {
  const chain = catalog.typeChain(type);
  const has = (types: string[]) => types.some((x) => chain.includes(x));
  return catalog.data.affixes.filter((a) => a.spawnable && a.frequency > 0 && has(a.includeTypes) && !has(a.excludeTypes));
};

/** 도박 결과가 무엇이든 접사 레벨이 level 이상인 최소 캐릭터 레벨 */
const safeFrom = (level: number, alvl: (character: number, gambled: number) => number) => {
  const ok = (c: number) => {
    const { min, max } = gambleItemLevels(c);
    return Array.from({ length: max - min + 1 }, (_, i) => min + i).every((ilvl) => alvl(c, ilvl) >= level);
  };
  return Array.from({ length: 99 }, (_, i) => i + 1).find(ok);
};

describe('도박 정보 화면', () => {
  it('난이도 셋의 확률이 같다 (다르면 화면을 난이도별로 나눠야 함)', () => {
    const values = catalog.data.gamble!.odds.map(({ difficulty: _, ...v }) => JSON.stringify(v));
    expect(values).toHaveLength(3);
    expect(new Set(values).size).toBe(1);
  });

  it('등급 확률', () => {
    expect(gambleScreen(catalog, 'ko').quality.map((r) => [r.text, r.value, r.aside])).toEqual([
      ['유니크', '0.05%', '2,000번에 1번'],
      ['세트', '0.1%', '1,000번에 1번'],
      ['레어', '10%', '10번에 1번'],
      ['매직', '89.85%', undefined],
    ]);
    expect(gambleScreen(catalog, 'ko').qualityLine).toBe('유니크 0.05% · 세트 0.1% · 레어 10% · 매직 89.85%');
  });

  it('사용자가 정한 아이템만, 그 순서로', () => {
    expect(gambleScreen(catalog, 'ko').items.map((x) => [x.title, x.note])).toEqual([
      ['아뮬', '목걸이'],
      ['반지', undefined],
      ['써클릿', undefined],
      ['체인 글러브 계열', '넉백장'],
      ['헤비 글러브 계열', '강타장'],
      ['레더 글러브 계열', '원소마·자벨마 장갑(캐스터 장갑)'],
      ['라이트 벨트 계열', '패캐 벨트(캐스터 벨트)'],
      ['벨트 계열', '상악 벨트(블러드 벨트)'],
      ['부츠 계열', '마쟁 신발(캐스터 신발)'],
      ['라이트 플레이트 부츠 계열', '라회 부츠(블러드 부츠)'],
    ]);
  });

  it.each([
    { code: 'amu', affix: "Arch-Angel's", level: 90, value: '2스킬 (90)', rare: ['레어 아뮬', 95], craft: 93 },
    { code: 'rin', affix: 'of the Vampire', level: 86, value: '듀얼링 마흡 (86)', rare: ['레어 반지', 91], craft: 89 },
  ])('$code 설명의 레벨 = 그 접사 레벨이 항상 되는 최소 캐릭터 레벨', ({ code, affix, level, value, rare, craft }) => {
    const [info] = gambleScreen(catalog, 'ko').items.find((x) => x.key === code)!.info;
    expect([info!.text, info!.value]).toEqual(['최고 숨렙', value]);
    expect(info!.children!.slice(0, 2).map((r) => [r.text, r.value])).toEqual([[rare[0], `${rare[1]}레벨 이상`], ['크래프트 재료용', `${craft}레벨 이상`]]);

    const base = catalog.base(code)!;
    const fits = affixesOn(base.type).filter((a) => a.name.en === affix);
    expect(fits.map((a) => a.level)).toEqual([level]);
    expect(safeFrom(level, (_, ilvl) => affixLevel(ilvl, base))).toBe(rare[1]);
    const recipes = craftRecipesFor(catalog, code);
    expect(recipes).toHaveLength(4);
    for (const recipe of recipes) {
      expect(safeFrom(level, (c, ilvl) => affixLevel(craftResultLevel(recipe, c, ilvl, base.level), base)), recipe.description).toBe(craft);
    }
  });

  it('반지 착용 96 방지: 80~83 은 마흡 6 만 빼고 모두 가능한 레벨', () => {
    const line = gambleScreen(catalog, 'ko').items.find((x) => x.key === 'rin')!.info[0]!.children![2]!;
    expect([line.text, line.value]).toEqual(['크래프트 착용 96 방지', '80~83레벨에 도박 후 제작 (마흡 6 제외)']);

    const usable = affixesOn('ring').filter((a) => a.rare && a.kind !== 'auto');
    const wearLevel = (a: (typeof usable)[number]) => a.levelReq + 10 + 3 * 4;
    const tooHigh = usable.filter((a) => wearLevel(a) >= 96);
    expect(tooHigh.map((a) => [a.name.en, a.level, wearLevel(a)])).toEqual([['of the Vampire', 86, 96]]);
    const others = Math.max(...usable.filter((a) => !tooHigh.includes(a)).map((a) => a.level));
    expect(others).toBe(77);

    const base = catalog.base('rin')!;
    const fits = (c: number) => {
      const { min, max } = gambleItemLevels(c);
      return craftRecipesFor(catalog, 'rin').every((r) =>
        Array.from({ length: max - min + 1 }, (_, i) => affixLevel(craftResultLevel(r, c, min + i, base.level), base)).every((l) => l >= others && l < 86));
    };
    expect(Array.from({ length: 99 }, (_, i) => i + 1).filter(fits)).toEqual([80, 81, 82, 83]);
  });

  it('써클릿 설명의 레벨: 2스킬 접사 레벨 − 베이스 가중치', () => {
    const [info] = gambleScreen(catalog, 'ko').items.find((x) => x.key === 'ci0')!.info;
    expect([info!.text, info!.value]).toEqual(['최고 숨렙', '2스킬 (90)']);
    expect(affixesOn('circ').filter((a) => a.name.en === "Arch-Angel's").map((a) => a.level)).toEqual([90]);
    const expected = ['ci0', 'ci1'].map((code) => {
      const base = catalog.base(code)!;
      return [base.name.ko, `${safeFrom(90, (_, ilvl) => affixLevel(ilvl, base))}레벨 이상 (숨렙 가중치 ${base.magicLevel})`];
    });
    expect(info!.children!.map((r) => [r.text, r.value])).toEqual(expected);
    expect(expected).toEqual([['써클릿', '92레벨 이상 (숨렙 가중치 3)'], ['코로니트', '87레벨 이상 (숨렙 가중치 8)']]);
  });

  it.each([
    { key: 'mgl', family: 'hitpower', type: 'glov', option: '힘', property: 'str', best: 15, level: 59, codes: ['mgl', 'xmg', 'umg'], lines: [['체인 글러브', '74레벨 이상'], ['헤비 브레이서', '82레벨 이상'], ['뱀브레이스', '82레벨 이상']] },
    { key: 'vgl', family: 'blood', type: 'glov', option: '힘', property: 'str', best: 15, level: 59, codes: ['vgl', 'xvg', 'uvg'], lines: [['헤비 글러브', '74레벨 이상'], ['샤크스킨 글러브', '81레벨 이상'], ['뱀파이어본 글러브', '82레벨 이상']] },
    { key: 'lgl', family: 'caster', type: 'glov', option: '힘', property: 'str', best: 15, level: 59, codes: ['lgl', 'xlg', 'ulg'], lines: [['레더 글러브', '74레벨 이상'], ['데몬하이드 글러브', '78레벨 이상'], ['브램블 미트', '82레벨 이상']] },
    { key: 'mbl', family: 'blood', type: 'belt', option: '힘', property: 'str', best: 30, level: 71, codes: ['zmb', 'umc'], lines: [['메쉬 벨트', '88레벨 이상'], ['미스릴 코일', '88레벨 이상']] },
    { key: 'vbl', family: 'caster', type: 'belt', option: '힘', property: 'str', best: 30, level: 71, codes: ['zvb', 'uvc'], lines: [['샤크스킨 벨트', '88레벨 이상'], ['뱀파이어팽 벨트', '88레벨 이상']] },
    { key: 'lbt', family: 'caster', type: 'boot', option: '마나', property: 'mana', best: 40, level: 52, codes: ['lbt', 'xlb', 'ulb'], lines: [['부츠', '74레벨 이상'], ['데몬하이드 부츠', '74레벨 이상'], ['웜하이드 부츠', '79레벨 이상']] },
    { key: 'tbt', family: 'blood', type: 'boot', option: '라회', property: 'regen', best: 5, level: 70, codes: ['tbt', 'xtb', 'utb'], lines: [['라이트 플레이트 부츠', '83레벨 이상'], ['배틀 부츠', '88레벨 이상'], ['미러드 부츠', '88레벨 이상']] },
  ])('$key $family 설명의 레벨: 크래프트 결과에 $option $best 가능 + 랜덤 접사 4개 확정', ({ key, family, type, option, property, best, level, codes, lines }) => {
    const [info] = gambleScreen(catalog, 'ko').items.find((x) => x.key === key)!.info;
    expect([info!.text, info!.value]).toEqual(['최고 숨렙', `${option} ${best} (${level})`]);
    expect(affixesOn(type).filter((a) => a.rare && a.kind !== 'auto' && a.mods.some((m) => m.property === property && m.max === best)).map((a) => a.level)).toEqual([level]);
    const expected = codes.map((code) => {
      const base = catalog.base(code)!;
      const [recipe] = craftRecipesFor(catalog, code);
      expect(craftFamily(recipe!)).toBe(family);
      const result = (c: number, ilvl: number) => craftResultLevel(recipe!, c, ilvl, base.level);
      const strength = safeFrom(level, (c, ilvl) => affixLevel(result(c, ilvl), base))!;
      const fourAffixes = safeFrom(1, (c, ilvl) => craftedAffixCountChances(result(c, ilvl))[4])!;
      return [base.name.ko, `${Math.max(strength, fourAffixes)}레벨 이상`];
    });
    expect(info!.children!.filter((r) => r.tone !== 'muted').map((r) => [r.text, r.value!.replace(/ \(.+\)$/, '')])).toEqual(expected);
    expect(expected).toEqual(lines);
  });

  it('칸이 모자란 벨트는 레벨 대신 이유만', () => {
    const unused = gambleScreen(catalog, 'ko').items.flatMap((x) => x.info.flatMap((r) => r.children ?? [])).filter((r) => r.tone === 'muted');
    expect(unused.map((r) => [r.text, r.value])).toEqual([['라이트 벨트', '+4칸이라 사용 X'], ['벨트', '+8칸이라 사용 X']]);
  });

  it.each([['amul', 90], ['ring', 86], ['circ', 90]])('%s 에 붙는 접사 중 최고 레벨은 %i', (type, level) => {
    expect(Math.max(...affixesOn(type).map((a) => a.level))).toBe(level);
  });
});
