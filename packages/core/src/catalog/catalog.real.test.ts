/**
 * 실제 게임 데이터(packages/data/game)로 계산 결과를 고정하는 테스트.
 * 여기 값들은 "현재 계산 결과" 이고, 게임과 대조 검증은 TODO.md 에 있다.
 * 검증 결과 틀린 게 있으면 코드와 이 테스트를 함께 고친다.
 */
import affixes from '@jupjup/data/game/3.4.95032/affixes.json';
import bases from '@jupjup/data/game/3.4.95032/bases.json';
import itemTypes from '@jupjup/data/game/3.4.95032/item-types.json';
import properties from '@jupjup/data/game/3.4.95032/properties.json';
import propertyGroups from '@jupjup/data/game/3.4.95032/property-groups.json';
import stats from '@jupjup/data/game/3.4.95032/stats.json';
import skills from '@jupjup/data/game/3.4.95032/skills.json';
import strings from '@jupjup/data/game/3.4.95032/strings.json';
import { describe, expect, it } from 'vitest';
import { createCatalog, type CatalogData } from './catalog';
import { possibleAffixes, type PossibleAffix } from './possible';
import { flattenStats } from './properties';

const catalog = createCatalog({
  itemTypes, bases, affixes, properties, propertyGroups, stats, skills, strings,
} as unknown as CatalogData);

const IAS = 'item_fasterattackrate';
const withStat = (list: PossibleAffix[], stat: string) =>
  list.filter((p) => flattenStats(p.mods).some((s) => s.stat === stat));
const all = (r: { prefixes: PossibleAffix[]; suffixes: PossibleAffix[] }) => [...r.prefixes, ...r.suffixes];

describe('real data 3.4.95032', () => {
  it('jewel IAS: only one affix, 15% fixed', () => {
    const ias = withStat(all(possibleAffixes(catalog, { baseCode: 'jew', quality: 'magic' })), IAS);
    expect(ias.map((p) => p.affix.name.ko)).toEqual(['열성의']);
    expect(flattenStats(ias[0]!.mods)).toEqual([{ stat: IAS, min: 15, max: 15 }]);
  });

  it('no IAS on small charm or circlet', () => {
    for (const baseCode of ['cm1', 'ci0', 'ci3']) {
      expect(withStat(all(possibleAffixes(catalog, { baseCode, quality: 'magic' })), IAS)).toEqual([]);
    }
  });

  it('charm life suffix: ilvl requirements and the unreachable grand charm 46-50', () => {
    const life = (baseCode: string) =>
      withStat(possibleAffixes(catalog, { baseCode, quality: 'magic' }).suffixes, 'maxhp')
        .map((p) => ({ v: flattenStats(p.mods).find((s) => s.stat === 'maxhp')!.max, ilvl: p.itemLevel!.min }))
        .sort((a, b) => b.v - a.v)[0];
    expect(life('cm1')).toEqual({ v: 20, ilvl: 61 });
    expect(life('cm2')).toEqual({ v: 35, ilvl: 81 });
    // 46-50 (alvl 110) 는 빠지고 41-45 (ilvl 91, 커뮤니티 자료와 일치) 가 최상
    expect(life('cm3')).toEqual({ v: 45, ilvl: 91 });
  });

  it('circlet all-res prefix: ilvl 52 on circlet, any ilvl on coronet+', () => {
    const prism = (baseCode: string) =>
      possibleAffixes(catalog, { baseCode, quality: 'magic' }).prefixes.find(
        (p) => p.affix.name.ko === '다채로운' && p.affix.includeTypes.includes('circ'),
      );
    expect(prism('ci0')!.itemLevel).toEqual({ min: 52, max: 99 });
    expect(prism('ci1')!.itemLevel).toEqual({ min: 1, max: 99 });
    // 매직 전용 → 레어 써클릿에는 없음
    expect(
      possibleAffixes(catalog, { baseCode: 'ci0', quality: 'rare' }).prefixes.some((p) => p.affix.name.ko === '다채로운'),
    ).toBe(false);
  });

  it('charms cannot be rare', () => {
    expect(possibleAffixes(catalog, { baseCode: 'cm1', quality: 'rare' }).notes).toEqual([
      '이 타입은 레어/크래프트로 나오지 않음',
    ]);
  });

  it('every spawnable affix mod resolves (no unknown properties)', () => {
    const unknown = catalog.data.affixes
      .filter((a) => a.spawnable)
      .flatMap((a) => a.mods.map((m) => ({ a: a.id, m: m.property, r: catalog.property(m.property) || m.propertyGroup })))
      .filter((x) => !x.r);
    expect(unknown).toEqual([]);
  });

  it('magic dagger: warlock skill-tab prefixes + warlock staff mods', () => {
    const r = possibleAffixes(catalog, { baseCode: 'dgr', quality: 'magic' });
    const tabs = r.prefixes
      .flatMap((p) => flattenStats(p.mods).filter((s) => s.stat === 'item_addskill_tab').map((s) => `${s.param}:+${s.max} ${p.affix.name.ko}`))
      .filter((x) => /^2[123]:/.test(x));
    expect(tabs).toEqual(expect.arrayContaining(['21:+3 고약한', '22:+3 금지된', '21:+2 무시무시한']));
    expect(r.staffMods?.classCode).toBe('war');
    // 공식 문자열에 NBSP 가 섞여 있음 (예: '정신\u00a0결계') → 공백 정규화 후 비교
    expect(r.staffMods?.skills.map((s) => s.name.ko.replace(/\s/g, ' '))).toEqual(expect.arrayContaining(['오염된 자 소환', '주술: 흡수', '악마 속박', '정신 결계']));
    // +3 스킬 트리 접두사는 매직 전용
    const rare = possibleAffixes(catalog, { baseCode: 'dgr', quality: 'rare' });
    expect(rare.prefixes.some((p) => p.affix.name.ko === '고약한')).toBe(false);
  });

  it("sorceress skill-tab prefixes spawn on staves (data typo 'staff' fixed to 'staf')", () => {
    const r = possibleAffixes(catalog, { typeCode: 'staf', quality: 'magic' });
    const names = r.prefixes.map((p) => p.affix.nameKey);
    expect(names).toEqual(expect.arrayContaining(['Burning', 'Sparking', 'Chilling', 'Glacial']));
  });

  it('auto mods: grimoire group 306 (magic/fire damage), not counted as prefix/suffix', () => {
    const r = possibleAffixes(catalog, { baseCode: 'waf', quality: 'magic' });
    expect(r.autoMods.length).toBe(8);
    expect(r.autoMods.every((a) => a.affix.group === 306)).toBe(true);
    expect([...r.prefixes, ...r.suffixes].some((a) => a.affix.kind === 'auto')).toBe(false);
    // 오토 모드 없는 베이스
    expect(possibleAffixes(catalog, { baseCode: 'dgr', quality: 'magic' }).autoMods).toEqual([]);
  });

  it('staff mods by type: wand=nec, orb=sor, amulet none', () => {
    expect(possibleAffixes(catalog, { typeCode: 'wand', quality: 'magic' }).staffMods?.classCode).toBe('nec');
    expect(possibleAffixes(catalog, { typeCode: 'orb', quality: 'magic' }).staffMods?.classCode).toBe('sor');
    expect(possibleAffixes(catalog, { typeCode: 'amul', quality: 'magic' }).staffMods).toBeUndefined();
  });

  it('staff mods are not inherited: throwing knife (tkni ⊂ knif) gets none', () => {
    expect(possibleAffixes(catalog, { typeCode: 'knif', quality: 'magic' }).staffMods?.classCode).toBe('war');
    expect(possibleAffixes(catalog, { typeCode: 'tkni', quality: 'magic' }).staffMods).toBeUndefined();
    expect(possibleAffixes(catalog, { baseCode: 'tkf', quality: 'magic' }).staffMods).toBeUndefined();
    expect(possibleAffixes(catalog, { baseCode: 'dgr', quality: 'magic' }).staffMods?.classCode).toBe('war');
  });

  it('slots from real type tree', () => {
    expect(catalog.slotOf(catalog.baseTypes(catalog.base('uap')!))).toBe('head');
    expect(catalog.slotOf(catalog.baseTypes(catalog.base('cm3')!))).toBe('charm');
    expect(catalog.slotOf(catalog.baseTypes(catalog.base('jew')!))).toBe('jewel');
    expect(catalog.slotOf(catalog.baseTypes(catalog.base('amu')!))).toBe('amulet');
  });
});
