import { describe, expect, test } from 'vitest';
import { bundledCatalog } from '../bundled';
import { userRules } from '../rules/load-rules.test-helper';
import type { Rule } from '../rules/rule';
import { buildLootFilter, isFilterableBase, isOverridden, isShown, lootFilterBases, mergeLootFilter, parseLootFilterOverrides, resetShown, setShown, type LootFilterOverrides } from './build';
import { formatLootFilter, parseLootFilter, type LootFilter } from './format';

const catalog = bundledCatalog();
const build = (rules: Rule[], overrides?: LootFilterOverrides) => buildLootFilter(catalog, lootFilterBases(catalog, rules), overrides);
/** 규칙이 이 베이스를 보이게 하는 등급 묶음 */
const shownGroups = (rules: Rule[], code: string) =>
  Object.entries(lootFilterBases(catalog, rules).find((b) => b.code === code)!.rules).flatMap(([g, r]) => (r.length ? [g] : []));
const rule = (r: Partial<Rule> & Pick<Rule, 'target'>): Rule => ({ id: 'x', wanted: [], tier: 'A', ...r });
/** 이 베이스를 숨기는 등급 (에테·소켓 체크는 '+es') */
const hiddenAs = (f: LootFilter, code: string) =>
  f.rules
    .filter((r) => r.equipmentItemCode?.includes(code))
    .flatMap((r) => [...(r.equipmentRarity ?? []), ...(r.filterEtherealSocketed ? ['+es'] : [])])
    .sort();

describe('buildLootFilter', () => {
  const monarch = rule({ target: { types: ['shie'], qualities: ['normal'], bases: ['uit'] }, sockets: { min: 4, max: 4 } });

  test('규칙이 있는 유형은 규칙에 맞는 베이스만 남기고 숨긴다', () => {
    const f = build([monarch]);
    expect(hiddenAs(f, 'uit')).toEqual([]);
    expect(hiddenAs(f, 'buc')).toEqual(['+es', 'hiQuality', 'normal']); // 매직·레어 방패는 규칙이 없어 보임
  });

  test('그 베이스에서 성립할 수 없는 규칙은 세지 않는다 (버클러는 4소켓 불가)', () => {
    const r = rule({ target: { types: ['shie'], qualities: ['normal'] }, sockets: { min: 4, max: 4 } });
    expect(shownGroups([r], 'uit')).toEqual(['normal']);
    expect(shownGroups([r], 'buc')).toEqual([]);
  });

  test('추가 옵션 묶음(extras)만 값어치 있는 규칙도 펼쳐서 본다', () => {
    const r = rule({
      target: { types: ['shie'], qualities: ['normal'], bases: ['uit'] },
      extrasOnly: true,
      extras: [{ tier: 'A', any: [{ sockets: { min: 4 } }] }],
    });
    expect(shownGroups([r], 'uit')).toEqual(['normal']);
  });

  test('숨김 규칙만 만들고, 세트·유니크·퀘스트·투척 물약은 건드리지 않는다', () => {
    const f = build(userRules);
    expect(f.rules.every((r) => r.ruleType === 'hide')).toBe(true);
    expect(f.rules.flatMap((r) => r.equipmentRarity ?? [])).not.toContain('unique');
    expect(f.rules.flatMap((r) => r.equipmentRarity ?? [])).not.toContain('set');
    for (const c of f.rules.flatMap((r) => r.equipmentItemCode ?? [])) expect(isFilterableBase(catalog.base(c)!), c).toBe(true);
    for (const c of ['leg', 'gps']) expect(hiddenAs(f, c)).toEqual([]);
  });

  test('규칙이 없는 유형은 숨기지 않는다', () => {
    expect(build([]).rules.map((r) => r.name)).toEqual(['하급']);
    const oneHanded = build([rule({ target: { types: ['axe'], qualities: ['normal'], bases: ['7wa'] }, sockets: { min: 5 } })]);
    expect(hiddenAs(oneHanded, 'hax')).toContain('normal');
    expect(hiddenAs(oneHanded, 'gax')).toEqual([]); // 양손 도끼는 다른 유형
    // 실제 규칙: 숨긴 베이스마다 같은 유형에 규칙이 성립하는 베이스가 있다
    const f = build(userRules);
    for (const [code, quality] of [['ob1', 'rare'], ['spr', 'magic'], ['wnd', 'rare']] as const) expect(hiddenAs(f, code), code).not.toContain(quality);
  });

  test('모든 장비 베이스가 부위 하나에 들어가고, 베이스 목록이 빈 규칙은 없다', () => {
    const none = lootFilterBases(catalog, []);
    expect(none.map((b) => b.code)).toEqual(catalog.data.bases.filter(isFilterableBase).map((b) => b.code));
    const hideAll = buildLootFilter(catalog, none, setShown(none, 'magic', false, {}));
    for (const b of none) expect(hiddenAs(hideAll, b.code), b.code).toEqual(['magic']);
    for (const r of build(userRules).rules.slice(1)) expect(r.equipmentItemCode?.length).toBeGreaterThan(0);
  });

  test('실제 규칙: 성립 규칙이 있는 베이스는 절대 숨기지 않는다', () => {
    const f = build(userRules);
    expect(hiddenAs(f, 'uit')).not.toContain('normal');
    expect(hiddenAs(f, 'uit')).not.toContain('+es');
    expect(hiddenAs(f, '7cr')).not.toContain('normal'); // 페이즈 블레이드
    expect(hiddenAs(f, 'hax')).toContain('normal'); // 핸드 액스
  });
});

describe('사용자가 고른 제외·추가', () => {
  const bases = lootFilterBases(catalog, userRules);
  const pick = (...codes: string[]) => bases.filter((b) => codes.includes(b.code));
  const [corona, shako] = [pick('urn')[0]!, pick('uap')[0]!];

  test('규칙 기본값 위에 제외·추가를 얹고, 고르지 않은 등급은 그대로', () => {
    expect([isShown(corona, 'magic', {}), isShown(shako, 'magic', {})]).toEqual([true, false]); // 극딮 뚜껑
    let o = setShown([corona], 'magic', false, {});
    o = setShown([shako], 'magic', true, o);
    const before = buildLootFilter(catalog, bases);
    const after = buildLootFilter(catalog, bases, o);
    expect(hiddenAs(after, 'urn')).toEqual([...hiddenAs(before, 'urn'), 'magic'].sort());
    expect(hiddenAs(after, 'uap')).toEqual(hiddenAs(before, 'uap').filter((x) => x !== 'magic'));
    expect(hiddenAs(after, 'uhm')).toEqual(hiddenAs(before, 'uhm'));
  });

  test('기본값으로 되돌리면 기록이 남지 않는다 (이후 규칙 변경을 따라감)', () => {
    const o = setShown([corona, shako], 'magic', false, {});
    expect(o).toEqual({ 'magic:urn': false }); // 샤코는 원래 숨김
    expect(isOverridden(corona, 'magic', o)).toBe(true);
    expect(setShown([corona], 'magic', true, o)).toEqual({});
  });

  test('resetShown: 그 베이스·등급만 되돌린다', () => {
    expect(resetShown([corona], 'magic', { 'magic:urn': false, 'rare:urn': true, 'magic:uap': true })).toEqual({ 'rare:urn': true, 'magic:uap': true });
  });

  test('저장된 값 읽기: 모르는 값은 버린다', () => {
    expect(parseLootFilterOverrides({ 'magic:urn': false, x: 1 })).toEqual({ 'magic:urn': false });
    for (const v of [undefined, null, [], '글자']) expect(parseLootFilterOverrides(v)).toEqual({});
  });
});

// 게임에서 내보낸 형식 그대로 (값은 줄인 예시)
const exported: LootFilter = {
  name: 'mine',
  rules: [
    { name: '골드', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, goldFilterValue: 1000 },
    { name: '물약', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, itemCode: ['hp1', 'mp1'] },
    { name: '잡템', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, itemCategory: ['ammo', 'scrlt'] },
    { name: '투척 물약', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, equipmentItemCode: ['gps', 'opl'] },
    { name: '단검', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, equipmentRarity: ['rare'], equipmentCategory: ['daggs'] },
    { name: '베이스만', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, equipmentItemCode: ['uit'] },
  ],
};

describe('필터 글자', () => {
  test('읽고 쓰면 그대로, 모르는 조건도 남긴다', () => {
    expect(parseLootFilter(formatLootFilter(exported))).toEqual(exported);
    const future = { ...exported, rules: [{ ...exported.rules[0]!, newKey: 1 }] };
    expect(parseLootFilter(JSON.stringify(future))).toEqual(future);
  });

  test('필터가 아닌 글자', () => {
    for (const s of ['', '모너크', '{}', '[1]', '{"name":"a","rules":[{}]}']) expect(parseLootFilter(s)).toBeUndefined();
  });

  test('합치기: 숨기기 아래 보이기 순서를 지키고 장비 규칙은 맨 아래', () => {
    const base = { enabled: true, filterEtherealSocketed: false };
    const mine: LootFilter = {
      name: 'mine',
      rules: [
        { ...base, name: '잡템 오프', ruleType: 'hide', itemCategory: ['misc'] },
        { ...base, name: '장비', ruleType: 'hide', equipmentRarity: ['magic'] },
        { ...base, name: '물약 온', ruleType: 'show', itemCode: ['hp5'] },
      ],
    };
    const generated = build([]);
    expect(mergeLootFilter(catalog, mine, generated).rules.map((r) => r.name)).toEqual(['잡템 오프', '물약 온', ...generated.rules.map((r) => r.name)]);
  });

  test('합치기: 쓰던 필터에서 장비 외 규칙만 이어 쓴다', () => {
    const generated = build([]);
    const m = mergeLootFilter(catalog, exported, generated);
    expect(m.rules.slice(0, 4).map((r) => r.name)).toEqual(['골드', '물약', '잡템', '투척 물약']);
    expect(m.rules.slice(4)).toEqual(generated.rules);
    expect(m.name).toBe('줍줍');
    // 이미 합친 필터를 다시 합쳐도 늘어나지 않는다
    expect(mergeLootFilter(catalog, m, generated)).toEqual(m);
  });
});
