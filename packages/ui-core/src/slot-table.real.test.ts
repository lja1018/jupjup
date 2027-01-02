import { bundledCatalog } from '@jupjup/core/bundled';
import { typeLabel, type DisplayMode, type Rule, type TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import { comboRules } from './combo-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { compareRows, slotRow, slotTexts, useTexts } from './card-text.test-helper';
import { QUALITY_LABEL } from './labels';
import type { Card, SlotCell } from './layout';
import { hasAffixNames, withoutAffixNames } from './slot-table';

const catalog = bundledCatalog();
const groupsOf = (query: string, mode: DisplayMode = 'ko', rules: Rule[] = userRules) => appraiseScreen(catalog, { query, rules, notes: notes as TypeNote[], mode, narrowBy: false }).groups.filter((g) => g.kind === 'item');
const card = (query: string, title: string, mode?: DisplayMode) => groupsOf(query, mode).flatMap((g) => g.items).find((x) => x.title === title)!.card!;

describe('필수·선호 표 (사용자 2026-12-28)', () => {
  it('매직: 접두·접미 1개, 하나에 한 줄씩 접사 이름과 함께', () => {
    expect(slotTexts(card('매직 모너크', '4소켓'))).toEqual([
      ['접두 1개', '4소켓 [보석공의]'],
      ['접미 1개', '쌍패 [차폐의]', '피 60 [거수의]', '중감 75 [반발의]', '패힛 17 [평형의]', '리콰 -30% [단순성의]'],
    ]);
  });

  it.each(['ko', 'both'] as const)('매직 아마존 투창 (%s): 접두 + 오토로 6 이 되는 투창은 접두와 오토로 나눠 접두 이름을 보인다', (mode) => {
    const [item] = groupsOf('매직 아마존 투창', mode)[0]!.items;
    expect(slotTexts(item!.card!)).toEqual([['접두 1개', '투창과 창 3 [창기병의]'], ['접미 1개', '공속 40 [기민의]'], ['오토', '투창과 창 3']]);
    // 목록 제목은 합친 수치 그대로
    if (mode === 'ko') expect(item!.title).toBe('투창과 창 6 + 공속 40');
  });

  it('매직 네크 방패: 포함되는 용도는 다른 용도로, 필요한 옵션은 전부', () => {
    const poison = card('매직 부두 머리', '독넥');
    expect(slotTexts(poison)).toEqual([
      ['접두 1개', '독과 뼈 3 [맹독]', '강령술사 2 [강령술사의]'],
      ['접미 1개', '- 쌍패 [차폐의]', '- 피 60 [거수의]', '- 내회 (에테) [자가 수리의, 회복의]'],
      ['스태프 최대 3개', '맹독 확산 3', '- 저항 감소   부활'],
      ['소켓', '- 2소켓(L)'],
    ]);
    expect(useTexts(poison)).toEqual([['사냥 독넥 극뎀 방패', '독과 뼈 3 · 맹독 확산 3 · 2소켓(L)']]);
    expect(useTexts(card('매직 부두 머리', '본넥'))).toEqual([
      ['PK 드넥전 극뎀 방패', '독과 뼈 3 · 뼈 창 3 · 뼈 영혼 3 · 2소켓(L)'],
      ['PK 어넥전 극뎀 방패', '독과 뼈 3 · 쌍패 · 뼈 창 3 · 2소켓(L)'],
    ]);
  });

  it('레어: 접두·접미 최대 3개, 접사 이름 없음. 다른 용도의 선호는 더해지는 것만', () => {
    const c = card('레어 반지', '패캐링');
    expect(slotTexts(c)).toEqual([['접두 최대 3개', '- 올레 11   마나 90'], ['접미 최대 3개', '패캐 10', '- 힘 20   민 15   피 40']]);
    expect(useTexts(c)).toEqual([
      ['패캐마흡링', '패캐 10 · 마흡 4↑', '선호 추가: 단일레지 30'],
      ['체라링', '패캐 10 · 체라 8%', '선호 추가: 단일레지 30   어레 150↑'],
    ]);
  });

  it('다른 용도의 선호가 일부만 같으면 전부 적는다 (해머딘 극딜)', () => {
    expect(useTexts(groupsOf('매직 셉터')[0]!.items[1]!.card!)).toEqual([['해머딘 극딜', '성기사 2 · 축복받은 망치 3 · 집중 3', '선호: 패캐 10   2소켓(L)']]);
  });

  it('크래프트: 종류는 이름에, 고정 옵션은 고정 줄에', () => {
    const c = card('크래프트 장갑', '강타장');
    expect(slotRow(c, '고정')).toEqual(['강타 10', '- 피 20']);
    expect(c.blocks.flatMap((b) => (b.kind === 'line' ? [b.line.text] : []))[0]).toBe('블러드 장갑 · 강타장');
  });

  it('베이스가 더 좁은 용도에는 그 베이스도, 필수까지 같은 용도는 제목에 함께', () => {
    const c = card('노멀 클로', '원한 · 혼돈');
    expect(useTexts(c).map((x) => x.slice(0, 2))).toEqual([
      ['혼돈', '정신 폭발 3 · 3소켓'],
      ['PK · 혼돈', '그레이터 탤런·루닉 탤런 · 정신 폭발 3 · 3소켓'],
      ['PK 트랩씬 · 혼돈', '그레이터 탤런·루닉 탤런 · 정신 폭발 3 · 번개 파수기 3 · 3소켓'],
      ['PK 무기막기 · 혼돈', '그레이터 탤런·루닉 탤런 · 정신 폭발 3 · 무기 막기 3 · 3소켓'],
    ]);
  });

  it('이 중 하나면 되는 스태프·오토도 1개 줄, 개수를 못 적는 줄에서만 " / "', () => {
    // 마나·피 중 하나가 꼭 있어야 하는 규칙은 지금 없어서 여기서 만든다
    const pool: Rule = { id: 'pool', target: { types: ['orb'], qualities: ['rare'] }, wanted: [{ stat: 'item_addclassskills', min: 2, param: 1, best: 2 }], tier: 'A', extrasOnly: true, extras: [{ tier: 'A', any: [{ stat: 'maxmana', min: 1 }, { stat: 'maxhp', min: 1 }] }] };
    expect(slotRow(groupsOf('레어 오브', 'ko', [pool])[0]!.items[0]!.card!, '접두·오토 1개')).toEqual(['마나   피']);
    // 직업 기술·부분 기술 중 하나인 레어 규칙은 지금 없어서 여기서 만든다
    const either = [{ stat: 'item_addclassskills', min: 2, param: 5, best: 2 }, { stat: 'item_addskill_tab', min: 2, param: 17, best: 2 }].map((skill, i): Rule => ({
      id: `either-${i}`, target: { types: ['pelt'], qualities: ['rare'] }, wanted: [skill, { stat: 'item_singleskill', min: 3, param: 245 }], tier: 'A', extras: [{ tier: 'A', any: [{ sockets: { min: 2 } }] }],
    }));
    expect(slotRow(groupsOf('레어 드루이드 투구', 'ko', either)[0]!.items[0]!.card!, '접두 최대 3개')).toEqual(['드루이드 2 / 원소 2', '- 2소켓']);
  });

  it('스태프 모드는 등급과 상관없이 최대 3개. 이미 필수인 스킬이 있으면 하나면 되는 것만 " / " (사용자 2026-12-28)', () => {
    const c = card('노멀 클로', '모자이크');
    expect(slotRow(c, '스태프 최대 3개')).toEqual(['불사조 일격 3   천둥의 손톱 3   얼음 칼날 3   무기 막기 3   그림자 달인 3   용의 꼬리 3   흐리기 3']);
    expect(JSON.stringify(c)).not.toContain('간혹');
    const helm = groupsOf('매직 바바리안 투구', 'ko', comboRules)[0]!.items.map((x) => slotRow(x.card!, '스태프 최대 3개')![0]);
    expect(helm).toContain('전투 지시 3   아이템 발견 3   외침 3 / 철갑 피부 3 / 타고난 저항 3');
  });

  it('접사 이름: 으뜸이 나오는 접사, 수치가 상관없으면 범위, 정하지 않은 기술은 없음', () => {
    const all = groupsOf('매직 써클릿').flatMap((g) => g.items.flatMap((x) => slotTexts(x.card!).flat())).join('   ');
    expect(all).toContain('패캐 20 [마술사의]');
    // 직업을 정하지 않은 규칙은 지금 매직에 없어서 여기서 만든다
    const anyClass: Rule = { id: 'any-class', target: { types: ['circ'], qualities: ['magic'] }, wanted: [{ stat: 'item_addclassskills', min: 2, best: 2 }, { stat: 'item_fastercastrate', min: 20, best: 20 }], tier: 'A' };
    expect(slotRow(groupsOf('매직 써클릿', 'ko', [anyClass])[0]!.items[0]!.card!, '접두 1개')).toEqual(['클래스 기술 2']);
    expect(slotRow(groupsOf('매직 셉터')[0]!.items[1]!.card!, '접미 1개')).toEqual(['- 패캐 10 [수습생의]']);
    const anyLife: Rule = { id: 'any-life', target: { types: ['pelt'], qualities: ['magic'] }, wanted: [{ stat: 'item_addclassskills', min: 2, param: 5, best: 2 }], tier: 'A', extras: [{ tier: 'A', any: [{ stat: 'maxhp', min: 1 }] }] };
    expect(slotRow(groupsOf('매직 드루 뚜껑', 'ko', [anyLife])[0]!.items[0]!.card!, '접미 1개')).toEqual(['- 피 [자칼의~거수의]']);
  });

  it('단일레지: 네 저항이 같은 수치로 모두 있을 때만, 모든 아이템 공통. 영어는 공식 문구 그대로', () => {
    expect(slotRow(card('크래프트 장갑', '원소마'), '접두 최대 3개')).toEqual(['활과 쇠뇌 2', '- 단일레지 30']);
    expect(slotRow(card('크래프트 허리띠', '상악 벨트'), '접두 최대 3개')).toEqual(['- 단일레지 20↑ (30)   방상 200']);
    expect(slotRow(card('크래프트 신발', '라회 부츠'), '접두 최대 3개')).toEqual(['- 라레 40   파레 40   포레 40']);
    expect(JSON.stringify(groupsOf('작은 부적', 'en')[0]!.items.map((x) => x.card))).not.toContain('단일레지');
  });

  it('한 접사의 짝(증어레)은 한 이름으로, 접두 둘을 더한 레어 무기는 합치지 않는다', () => {
    const two: Rule = { id: 'ed-ar', target: { types: ['mele'], qualities: ['rare'], twoHanded: true }, wanted: [{ stat: 'item_maxdamage_percent', min: 450, best: 450 }, { stat: 'tohit', min: 250, best: 250 }], tier: 'A' };
    expect(slotRow(groupsOf('레어 근접 무기', 'ko', [two])[0]!.items[0]!.card!, '접두 최대 3개')).toEqual(['증뎀 450   어레 250']);
    expect(slotRow(card('매직 팔라딘 방패', '증어레 65/121'), '오토')).toEqual(['증어레 65/121']);
  });

  it('접사 이름 숨기기: 이름만 빠지고 옵션은 그대로', () => {
    const c = card('매직 모너크', '4소켓');
    const bare = withoutAffixNames(c);
    expect([hasAffixNames(c), hasAffixNames(bare)]).toEqual([true, false]);
    expect(slotTexts(bare)).toEqual([['접두 1개', '4소켓'], ['접미 1개', '쌍패   피 60   중감 75   패힛 17   리콰 -30%']]);
    expect(slotTexts(c)[1]).toHaveLength(6);
    expect(hasAffixNames(card('레어 반지', '패캐링'))).toBe(false);
  });

  it('병기 모드: 표는 한글만, 영문은 정확한 명칭에. 영어는 공식 문구', () => {
    expect(slotTexts(card('매직 부두 머리', '독넥', 'both'))).toEqual(slotTexts(card('매직 부두 머리', '독넥')));
    const cells = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'slots' ? b.rows.flatMap((r) => r.required.flatMap((l) => l.cells)) : []));
    expect(cells(card('매직 부두 머리', '독넥', 'both')).some((x) => /Poison/.test(x.full ?? ''))).toBe(true);
    expect(slotRow(card('매직 부두 머리', '독넥', 'en'), '접두 1개')).toEqual(['+3 to Poison and Bone Skills [Venomous]', '+2 to Necromancer Skill Levels [Necromancer\'s]']);
  });
});

it('모든 규칙의 카드가 같은 표기를 쓴다', () => {
  const queries = new Set(userRules.flatMap((r) => (r.target.qualities ?? []).filter((q) => q !== 'unique' && q !== 'set').flatMap((q) => [...(r.target.types ?? []).map((x) => typeLabel(catalog, x).ko), ...(r.target.bases ?? []).slice(0, 2).map((x) => catalog.base(x)!.name.ko)].map((name) => `${QUALITY_LABEL[q]!.ko} ${name}`))));
  expect(queries.size).toBeGreaterThan(80);
  let tables = 0;
  for (const q of queries)
    for (const g of groupsOf(q).filter((x) => !/세트|유니크/.test(x.header.title)))
      for (const x of g.items)
        for (const b of x.card!.blocks) {
          const at = `${q} — ${x.title}`;
          expect(b.kind, at).not.toBe('choice');
          expect(b.kind === 'line' && b.line.tone === 'preferred' && !x.card!.blocks.some((y) => y.kind === 'line' && y.line.text.startsWith('합계')), at).toBe(false);
          if (b.kind !== 'slots' && b.kind !== 'uses') continue;
          tables++;
          const cells: SlotCell[] = b.kind === 'slots' ? b.rows.flatMap((r) => [...r.required, ...r.preferred].flatMap((l) => l.cells)) : b.items.flatMap((u) => u.preferred?.cells ?? []);
          for (const c of cells) {
            // 기호로 잇지 않는다. '3↑' 은 스킬의 끝이라 '3'
            expect(c.text, at).not.toMatch(/ \+ |또는 [가-힣]|전용\)|, | 기술 \d(?<!클래스 기술 \d)/);
          }
          if (b.kind !== 'slots') continue;
          expect(b.rows.length, at).toBeGreaterThan(0);
          for (const r of b.rows) {
            expect(r.required.length + r.preferred.length, `${at} ${r.label}`).toBeGreaterThan(0);
            // 선호 스킬은 이름만
            if (r.label === '스태프') expect(r.count, at).toBe('최대 3개');
            if (r.label === '스태프') for (const c of r.preferred.flatMap((l) => l.cells)) expect(c.text, at).not.toMatch(/ \(?\d/);
          }
        }
  expect(tables).toBeGreaterThan(200);
});

it('전체 비교도 카드와 같은 표기: "또는"·" + "·쉼표 없이 짧은 이름을 간격으로', () => {
  const bone = groupsOf('매직 부두 머리')[0]!.compare!.card;
  expect(compareRows(bone)).toEqual([
    ['독과 뼈 3   강령술사 2'], ['맹독 확산 3', '독넥'], ['뼈 창 3', '본넥'], [''],
    ['독과 뼈 3'], ['맹독 확산 3   2소켓(L)', '사냥 독넥 극뎀 방패'], ['뼈 창 3   뼈 영혼 3   2소켓(L)', 'PK 드넥전 극뎀 방패'], ['쌍패   뼈 창 3   2소켓(L)', 'PK 어넥전 극뎀 방패'],
  ]);
  let rows = 0;
  for (const q of new Set(userRules.flatMap((r) => (r.target.types ?? []).flatMap((x) => (r.target.qualities ?? []).map((y) => `${QUALITY_LABEL[y]!.ko} ${typeLabel(catalog, x).ko}`)))))
    for (const g of groupsOf(q)) for (const [text] of g.compare ? compareRows(g.compare.card).map((r) => [r.join(' | ')]) : []) {
      rows++;
      expect(text, q).not.toMatch(/또는| \+ |, /);
    }
  expect(rows).toBeGreaterThan(100);
});

describe("목록의 기술 이름도 카드처럼 '기술' 없이 (사용자 2026-12-28)", () => {
  const subtitle = (query: string, key: string, mode?: DisplayMode) => groupsOf(query, mode).flatMap((g) => g.items).find((x) => x.key === key)!.subtitle;
  it('계열·직업·둘 중 하나', () => {
    expect(subtitle('레어 장갑', 'rare-gloves-jav2-ias20')).toBe('투창과 창 2 또는 활과 쇠뇌 2 또는 지속 효과와 마법 2 또는 무술 2 + 공속 20');
    expect(groupsOf('레어 네크 방패').flatMap((g) => g.items)[0]!.subtitle).toBe('강령술사 2 + 2소켓 + 쌍패 + 맹독 확산 3↑');
    expect(subtitle('레어 투창 장갑', 'rare-gloves-jav2-ias20', 'both')).toBe('투창과 창 2 + 공속 20');
  });
  it('영어는 공식 문구 그대로, 복사하는 글자도 그대로', () => {
    expect(subtitle('레어 장갑', 'rare-gloves-jav2-ias20', 'en')).toContain('to Javelin and Spear Skills');
    expect(groupsOf('레어 투창 장갑').flatMap((g) => g.items).find((x) => x.key === 'rare-gloves-jav2-ias20')!.actions[0]!.payload).toBe('투창과 창 기술 2 + 공속 20');
  });
});
