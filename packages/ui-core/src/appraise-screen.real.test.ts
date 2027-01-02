import { bundledCatalog } from '@jupjup/core/bundled';
import { appraise, expandRules, quickAppraise, runewordAliases, type Rule, type TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import { comboRules } from './combo-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen, noteOutline } from './appraise-screen';
import { COLOR_LABEL } from './format';
import { slotTexts, useTexts } from './card-text.test-helper';
import type { ResultGroup, Section } from './layout';

const catalog = bundledCatalog();
const screen = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' });
const section = (s: Section[], role: Section['role']) => s.find((x) => x.role === role);
const rowsOf = (s: Section | undefined) => (s?.rows ?? []).map((r) => [r.text, (r.tags ?? []).map((t) => t.text)]);
const itemGroup = (g: ResultGroup[]) => g.find((x) => x.kind === 'item')!;

describe('item group header', () => {
  it('매직 모너크: title, quality tone', () => {
    const g = itemGroup(screen('매직 모너크').groups);
    expect(g.header.title).toBe('모너크 · 매직');
    expect(g.header.subtitle).toBe('엘리트');
    const image = g.items[0]!.card!.blocks[0]!;
    expect(image.kind === 'image' && image.beside?.[0]).toEqual({ text: '모너크 · 엘리트', tone: 'magic', copy: '모너크' });
  });
});

describe('베이스 이름으로 그 베이스의 유니크까지', () => {
  const titles = (q: string) => screen(q).groups.map((g) => g.header.title);
  it('샤코: 유니크 먼저, 베이스는 뒤에, 묶음 키는 겹치지 않는다', () => {
    expect(titles('샤코')).toEqual(['할리퀸 관모 · 유니크', '샤코 · 레어']);
    for (const q of ['유닉 샤코', '유니크샤코']) expect(titles(q), q).toEqual(['할리퀸 관모 · 유니크']);
    const keys = screen('유닉 페이즈 블레이드').groups.map((g) => g.key);
    expect(new Set(keys).size).toBe(2);
  });
  it('규칙이 없는 유니크: 고정 옵션은 보이고, 안내 문장 대신 작은 표시만', () => {
    const g = itemGroup(appraiseScreen(catalog, { query: '조던', rules: [], notes: [], mode: 'ko' }).groups);
    expect(section(g.sections, 'fixed')!.rows.length).toBeGreaterThan(0);
    expect(g.items).toEqual([]);
    expect(g.empty).toMatchObject({ title: '요르단의 반지', mark: '기준 없음' });
    expect(g.empty?.description).toBeUndefined();
  });
});

describe('기존 규칙의 선호 옵션을 더 높은 수치로 요구하는 규칙', () => {
  it.each(['노말 드루 뚜껑', '엘리드루'])('%s: 3회오리 + 3허리케인은 별도 줄, 허리케인이 한 줄에 두 번 나오지 않는다', (query) => {
    const items = screen(query).groups.flatMap((g) => g.items).filter((x) => x.title === '착란 · 엘리드루');
    const tags = (role: Section['role']) => items.map((x) => rowsOf(section(x.detail, role)).flatMap(([, t]) => t));
    expect(tags('core')).toHaveLength(2);
    expect(tags('core')).toEqual(expect.arrayContaining([['회오리바람 3↑', '3소켓'], ['회오리바람 3↑', '허리케인 3↑', '3소켓']]));
    expect(tags('extras')).toEqual(expect.arrayContaining([['허리케인', '회색곰 소환', '태양의 덩굴'], ['회오리 갑옷 3↑']]));
  });
});

describe('조건 없이 값어치 있는 유니크', () => {
  it.each([
    ['조던', '요르단의 반지'],
    ['마라', '마라의 만화경'],
    ['애니', '어나이얼러스'],
    ['토치', '지옥불 횃불'],
    ['유닉 샤코', '할리퀸 관모'],
  ])('%s: 이름만, 선호 옵션 없음', (query, name) => {
    const g = itemGroup(screen(query).groups);
    expect(g.items.map((x) => x.title)).toEqual([name]);
    expect(rowsOf(section(g.items[0]!.detail, 'core'))).toEqual([['필수', [name]]]);
    expect(section(g.items[0]!.detail, 'extras')).toBeUndefined();
  });
  it('종류로 찾아도 고정 옵션이 항목 상세에 나온다 (이름으로 찾았을 때와 같은 내용, 겹치지 않게)', () => {
    for (const [type, name] of [['작은 부적', '애니'], ['큰 부적', '토치'], ['유니크 목걸이', '마라'], ['유니크 반지', '조던']] as const) {
      const byType = screen(type).groups.find((g) => g.key.endsWith(':unique'))!;
      const byName = itemGroup(screen(name).groups);
      const fixed = section(byName.sections, 'fixed');
      expect(fixed!.rows.length, name).toBeGreaterThan(0);
      expect(section(byType.items.find((x) => x.title === byName.items[0]!.title)!.detail, 'fixed'), type).toEqual(fixed);
      expect(section(byName.items[0]!.detail, 'fixed'), name).toBeUndefined();
    }
  });
  it('부적 검색: 매직 부적 바로 뒤에 유니크 부적', () => {
    expect(screen('부적').groups.map((g) => g.header.title)).toEqual(['작은 부적', '작은 부적 · 유니크', '큰 부적', '큰 부적 · 유니크', '거대 부적']);
  });
});

describe('부적', () => {
  /** 유니크 부적 묶음(어나이얼러스·지옥불 횃불)은 빼고 매직 부적만 */
  const magicOnly = (groups: ResultGroup[]) => groups.filter((g) => g.kind === 'item' && !g.key.includes(':unique'));
  const only = (query: string) => {
    const groups = magicOnly(screen(query).groups);
    expect(groups).toHaveLength(1);
    return groups[0]!;
  };
  /** 카드의 줄: [왼쪽 옵션들, 오른쪽 옵션들] */
  const pairs = (g: ResultGroup) => {
    expect(g.items).toHaveLength(1);
    expect(g.compare).toBeUndefined();
    return g.items[0]!.card!.blocks.flatMap((b) => (b.kind === 'slots' ? b.rows.map((r) => [(r.heads?.map((x) => x.text) ?? [r.label]).join(' '), r.required[0]!.cells.map((x) => x.text).join(' ')]) : []));
  };
  it('작은 부적: 카드 한 장, 오른쪽이 같은 옵션은 한 칸에, 그것만으로 되는 것은 단독', () => {
    expect(pairs(only('작은 부적'))).toEqual([
      ['피 (20)', '단일레지 (11) 올레 (5) 마나 (17) 어레 (36) 방어력 (30) 맥어레 (3/20) 민뎀 라뎀 (1-71) 파뎀 (19-29) 콜뎀 (10-20) 독뎀 (175)'],
      ['삥 (10)', '단일레지 (11) 올레 (5) 마나 (17) 어레 (36) 방어력 (30) 맥어레 (3/20)'],
      ['패힛 (5)', '단일레지 (11) 올레 (5) 마나 (17) 어레 (36) 맥어레 (3/20)'],
      ['달려 (3) 매찬 (7)', '단일레지 (11) 올레 (5) 맥어레 (3/20)'],
      ['라뎀 (1-28) 파뎀 (7-13) 콜뎀 (5-9)', '맥어레 (3/20)'],
      ['단독', '라뎀 (2-99) 파뎀 (26-42) 콜뎀 (15-29) 맥어레 (4/20) 독뎀 (451)'],
    ]);
  });
  it('옵션을 함께 검색하면 해당하는 줄만', () => {
    expect(pairs(only('달려 작은 부적'))).toEqual([['달려 (3)', '단일레지 (11) 올레 (5) 맥어레 (3/20)']]);
    // 극독참 = 독 접두 + 독 접미의 합만, 독참은 독뎀 전부
    expect(pairs(only('극독참'))).toEqual([['단독', '독뎀 (451)']]);
    expect(pairs(only('독참'))).toEqual([['피 (20)', '독뎀 (175)'], ['단독', '독뎀 (451)']]);
    expect(pairs(only('자벨참'))).toEqual([['피 (45) 삥 (40) 달려 (7)', '투창과 창']]);
    expect(pairs(only('맥어레 큰 부적'))).toEqual([['피 (35) 삥 (22) 패힛 (8) 달려 (5) 힘 (5) 민 (5)', '맥어레 (6/48)'], ['단독', '맥어레 (8/48)']]);
  });
  it('메모가 있는 규칙이 섞여도 메모가 사라지지 않는다', () => {
    const rule: Rule = { id: 'c', target: { types: ['scha'], qualities: ['magic'] }, tier: 'A', note: '메모', wanted: [{ stat: 'maxhp', min: 1, best: 20 }] };
    const g = appraiseScreen(catalog, { query: '작은 부적', rules: [rule], notes: [], mode: 'ko' }).groups[0]!;
    expect(JSON.stringify(g.items[0]!.card)).toContain('메모');
  });
  it('라뎀 99 참은 접두 + 접미가 모두 있어야 한다', () => {
    // 둘 다 붙어야 나오는 값이라 피(접미)와는 같이 붙지 못한다
    const rule: Rule = { id: 'c', target: { types: ['scha'], qualities: ['magic'] }, tier: 'A', wanted: [{ stat: 'lightmaxdam', min: 1, best: 99 }, { stat: 'maxhp', min: 1, best: 20 }] };
    expect(appraiseScreen(catalog, { query: '매직 작은 부적', rules: [rule], notes: [], mode: 'ko' }).groups[0]!.items).toEqual([]);
  });
  it('큰·거대 부적', () => {
    expect(pairs(only('큰 부적'))).toEqual([
      ['피 (35)', '단일레지 (15) 올레 (8) 마나 (34) 어레 (77) 방어력 (60) 맥어레 (6/48) 라뎀 (1-90) 파뎀 (27-43) 콜뎀 (15-30)'],
      ['삥 (22)', '단일레지 (15) 올레 (8) 마나 (34) 어레 (77) 방어력 (60) 맥어레 (6/48)'],
      ['패힛 (8)', '단일레지 (15) 올레 (8) 어레 (77) 맥어레 (6/48)'],
      ['달려 (5)', '단일레지 (15) 올레 (8) 마나 (34) 어레 (77) 맥어레 (6/48)'],
      ['맥뎀 (2)', '단일레지 (15)'],
      ['힘 (5) 민 (5)', '맥어레 (6/48)'],
      ['단독', '맥어레 (8/48)'],
    ]);
    expect(pairs(only('거대 부적'))).toEqual([
      ['피 (45)', '단일레지 (30) 올레 (15) 마나 (59) 어레 (132) 방어력 (100) 맥어레 (10/76) 민뎀 (3) 기술 트리'],
      ['삥 (40)', '단일레지 (30) 올레 (15) 마나 (59) 어레 (132) 방어력 (100) 맥어레 (10/76) 기술 트리'],
      ['패힛 (12)', '단일레지 (30) 올레 (15) 마나 (59) 어레 (132) 방어력 (100) 맥어레 (10/76)'],
      ['달려 (7)', '단일레지 (30) 올레 (15) 어레 (132) 방어력 (100) 맥어레 (10/76) 기술 트리'],
      ['단독', '맥어레 (14/76)'],
    ]);
  });
  it.each(['부적', '참', '매직 부적', 'charm'])('%s: 작은·큰·거대 부적을 모두', (query) => {
    const s = screen(query);
    expect(s.empty).toBeUndefined();
    // '참' 은 룬(Cham)의 정식 이름이기도 해서 룬 묶음이 함께 나온다 (rune-groups.real.test.ts)
    const groups = magicOnly(s.groups);
    expect(s.groups.filter((g) => g.kind !== 'item').length).toBe(query === '참' ? 2 : 0);
    expect(groups.map((g) => g.header.title)).toEqual(['작은 부적', '큰 부적', '거대 부적']);
    // 매직으로만 나오므로 등급은 제목에도 부제에도 없다
    expect(groups.map((g) => g.header)).toEqual([{ title: '작은 부적' }, { title: '큰 부적' }, { title: '거대 부적' }]);
    expect(groups).toEqual(['작은 부적', '큰 부적', '거대 부적'].map(only));
  });
  it.each([['스몰참', '작은 부적'], ['스참', '작은 부적'], ['작은참', '작은 부적'], ['라지참', '큰 부적'], ['라참', '큰 부적'], ['그랜드참', '거대 부적'], ['그참', '거대 부적']])('%s → %s', (alias, name) => {
    expect(only(alias)).toEqual(only(name));
  });
  it('영어: 이름 (최대치)', () => {
    const g = appraiseScreen(catalog, { query: '작은 부적', rules: userRules, notes: [], mode: 'en' }).groups[0]!;
    const [head, options] = pairs(g)[0]!;
    expect(head).toBe('Life (20)');
    for (const x of ['Fire Resist (11)', 'All Resistances (5)', 'Maximum Damage (3) · Attack Rating (20)', 'Maximum Poison Damage (175)']) expect(options).toContain(x);
  });
  it('어떤 묶음도 제목이 비거나 "1↑" 가 나오지 않는다', () => {
    for (const query of ['부적', '주얼', '반지', '목걸이', '신발', '장갑', '벨트', '투구', '셉터', '검'])
      for (const g of screen(query).groups)
        for (const x of g.items) {
          expect(x.title, `${query} ${x.key}`).not.toBe('');
          for (const text of [x.title, x.subtitle ?? '', ...x.detail.flatMap((d) => d.rows.flatMap((r) => r.tags?.map((y) => y.text) ?? []))]) {
            expect(text).not.toMatch(/(^|\D)1\+/);
            expect(text).toBe(text.trim());
          }
        }
  });
});

describe('매직 주얼 (사용자 2026-12-28: 부적과 같은 방식)', () => {
  const jewel = (query: string, quality = 'magic') => appraiseScreen(catalog, { query, rules: userRules, notes: [], mode: 'ko' }).groups.find((g) => g.key === `type:jewl:${quality}`)!;
  const rows = (query: string) => {
    const g = jewel(query);
    expect(g.items.map((x) => x.title)).toEqual(['매직 주얼']);
    expect(g.compare).toBeUndefined();
    return g.items[0]!.card!.blocks.flatMap((b) => (b.kind === 'slots' ? b.rows.map((r) => [(r.heads?.map((x) => x.text) ?? [r.label]).join(' '), r.required[0]!.cells.map((x) => x.text).join(' ')]) : []));
  };
  const memo = (query: string) => jewel(query).items[0]!.card!.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));
  it('카드 한 장에 모든 조합, 왼쪽 = 접미', () => {
    expect(rows('매직 주얼')).toEqual([
      ['공속 15', '증뎀 40 단일레지 30 올레 15 어레 100 맥뎀 15 민뎀 8 마상 3'],
      ['맥뎀 15', '증뎀 40 올레 15 어레 100'],
      ['민뎀 10 리콰 -15% 힘 9 민 9', '증뎀 40 어레 100 맥뎀 15'],
      ['삥 30 피 20 라뎀 100', '증뎀 40'],
      ['패힛 7', '올레 15'],
    ]);
  });
  it('옵션으로 찾으면 해당하는 줄만', () => {
    expect(rows('지증속 주얼')).toEqual([['공속 15', '증뎀 40']]);
    expect(rows('라뎀 주얼')).toEqual([['라뎀 100', '증뎀 40']]);
    expect(rows('힘 주얼')).toEqual([['힘 9', '증뎀 40 어레 100 맥뎀 15']]);
    expect(rows('맥어레 주얼')).toEqual([['맥뎀 15', '어레 100']]);
  });
  it('메모는 카드 아래에 한 번만, 옵션 메모는 그 옵션이 나올 때만', () => {
    expect(memo('매직 주얼')).toEqual(['주얼은 으뜸(맥스치)만 취급', '단일 저항 중엔 거의 파레만']);
    expect(memo('힘 주얼')).toEqual(['주얼은 으뜸(맥스치)만 취급']);
  });
});

describe('rule families', () => {
  it('레어 반지 듀얼링: title = use, subtitle = core, rare rows not split by slot', () => {
    const g = itemGroup(screen('레어 반지').groups);
    const ml = g.items.find((x) => x.title.startsWith('듀얼링'))!;
    expect(ml.subtitle).toBe('라흡 5↑ + 마흡 4↑');
    expect(ml.tooltip).toContain('+');
    expect(ml.accessories).toEqual([]);
    expect(section(ml.detail, 'use')?.rows.map((r) => r.text)).toEqual(['듀얼링 · 밀리 캐릭']);
    const core = section(ml.detail, 'core')!;
    expect(core.rows.map((r) => [r.text, r.tone, r.tags!.length])).toEqual([['필수', 'slot.all', 2]]);
    const extras = section(ml.detail, 'extras')!;
    expect(extras.rows).toHaveLength(1);
    expect(extras.rows[0]!.text).toBe('선호');
    const texts = extras.rows[0]!.tags!.map((t) => t.text);
    expect(new Set(texts).size).toBe(texts.length);
    expect(ml.actions).toEqual([{ id: 'copy', label: '핵심 옵션 복사', payload: '라흡 5↑ + 마흡 4↑' }]);
  });
  it('매직 모너크: one family without root — 필수 접두 / 다음 접미 중 하나', () => {
    const g = itemGroup(screen('매직 모너크').groups);
    expect(g.items).toHaveLength(1);
    const f = g.items[0]!;
    expect(f.subtitle).toBe('+ 다음 중 하나');
    expect(f.accessories[0]?.text).toMatch(/^\d+종$/);
    expect(rowsOf(section(f.detail, 'core'))).toEqual([['필수', ['4소켓']]]);
    const ex = section(f.detail, 'extras')!;
    expect(ex.rows.map((r) => [r.text, r.tone, r.tags!.length])).toEqual([['다음 접미 중 하나', 'slot.suffix', 5]]);
    const notes = section(f.detail, 'notes')!.rows.map((r) => r.text);
    expect(notes).toContain('4소켓 가능 베이스는 모너크·이지스·워드뿐. 이 중 요구 힘이 제일 낮은 모너크를 제일 선호');
  });
  it('element tone wins over slot tone', () => {
    const g = itemGroup(screen('크래프트 장갑').groups);
    const tags = g.items.flatMap((i) => i.detail.flatMap((s) => s.rows.flatMap((r) => r.tags ?? [])));
    expect(tags.find((x) => x.text === '파레 30')).toMatchObject({ tone: 'element.fire', full: '화염 저항 30 (으뜸)' });
  });
  it('함성검: 색이 바뀌는 옵션은 그 색의 태그 (속성 색보다 우선), 나머지는 그대로', () => {
    const tags = screen('매직 검').groups.flatMap((g) => g.items.flatMap((i) => i.detail.flatMap((s) => s.rows.flatMap((r) => r.tags ?? []))));
    const tone = (text: string) => tags.find((x) => x.text === text)?.tone;
    expect(tone('라흡 (Crystal Red)')).toBe('itemColor.cred');
    expect(tone('파뎀 (Dark Red)')).toBe('itemColor.dred');
    expect(tone('맥뎀 (Black)')).toBe('itemColor.blac');
    expect(tone('공속 40 (Dark Yellow)')).toBe('itemColor.dyel');
    expect(tone('공속 40')).toBe('slot.suffix');
    expect(tone('내회')).toBe('slot.suffix');
    // 데이터의 모든 색 코드에 이름이 있다
    const codes = new Set(catalog.data.affixes.flatMap((a) => a.transformColor ?? []));
    for (const c of codes) expect(COLOR_LABEL[c], c).toBeDefined();
  });
  it('세트 헤비 브레이서: matching set item, set name and fixed options as group sections', () => {
    const g = itemGroup(screen('세트 헤비 브레이서').groups);
    // 아이템 이름은 필수 줄에만 (따로 '해당 아이템' 으로 반복하지 않는다)
    expect(rowsOf(section(g.items[0]!.detail, 'core'))).toEqual([['필수', ['트래그울의 발톱', '방어 97↑ (업그레이드 후)']]]);
    expect(g.items[0]!.detail.map((s) => s.role)).toEqual(['core', 'notes', 'fixed']);
    const claws = itemGroup(screen('트랑장').groups);
    expect(section(claws.sections, 'set')?.rows[0]?.text).toBeTruthy();
    expect(section(claws.sections, 'fixed')?.note).toMatch(/^Lv\d+$/);
    expect(section(claws.sections, 'fixed')!.rows.length).toBeGreaterThan(3);
    expect(section(claws.sections, 'fixed')!.look).toBe('tooltip');
  });
  it('고정 옵션 줄: spans 의 variable = 굴림 범위', () => {
    const g = itemGroup(screen('전쟁 여행자').groups);
    const row = section(g.sections, 'fixed')!.rows.find((r) => r.text.startsWith('방어력'))!;
    expect(row.spans?.filter((s) => s.tone === 'variable').map((s) => s.text)).toEqual(['+150~190%']);
    const rw = screen('죽숨').groups[0]!.items[0]!;
    expect(section(rw.detail, 'options')!.look).toBe('tooltip');
  });
});

describe('empty states', () => {
  it('group with no hits explains why', () => {
    const g = itemGroup(screen('유니크 미니언 스컬').groups);
    expect(g.items).toEqual([]);
    expect(g.empty?.title).toBe('쓸모있는 옵션 없음');
    expect(g.empty?.description).toMatch(/^규칙 \d+개 중 성립하는 것 없음/);
  });
  it('no rules: 미등록 (아직 모름) vs 사용 안 함 (확정)', () => {
    const empty = (q: string) => itemGroup(screen(q).groups).empty!;
    for (const q of ['매직 신발', '매직 벨트', '노멀 석궁', '자해의 가지']) expect(empty(q).mark, q).toBe('기준 없음');
    for (const q of ['레어 원드', '레어 글레이브', '레어 투척 도끼', '노멀 장갑', '상급 써클릿']) {
      expect(empty(q), q).toMatchObject({ title: '쓸모있는 옵션 없음', description: '사용하는 것 없음 (확정).' });
      expect(empty(q).mark, q).toBeUndefined();
    }
  });
  it('자해의 가지 설명은 그 아이템에만', () => {
    const all = (q: string) => JSON.stringify(itemGroup(screen(q).groups));
    expect(all('자해의 가지')).toContain('PK 엘리드루');
    for (const q of ['뼈그늘', '데스웹', '유니크 원드']) expect(all(q), q).not.toContain('PK 엘리드루');
  });
  it('screen-level', () => {
    expect(screen('').empty?.title).toBe('등급 + 아이템을 입력하세요');
    // 등급·에테만 쓰면 아이템 이름을 함께 쓰라는 안내. 예시는 쓸모있는 옵션이 나오는 검색어
    for (const q of ['매직', 'magic', '레어', '노멀', '상급', '세트', '유니크', '에테', '매직 에테', '"매직"', '매직.']) {
      const { groups, empty } = screen(q);
      expect({ groups, title: empty?.title, suggestions: empty?.suggestions }, q).toEqual({ groups: [], title: '아이템 이름도 함께 입력하세요', suggestions: undefined });
      expect(screen(empty!.description!.replace('예: ', '')).groups.some((g) => g.items.length), q).toBe(true);
    }
    expect(screen('매직').empty?.description).toBe('예: 매직 모너크');
    expect(screen('에테').empty?.description).toBe('예: 에테 콜로서스 블레이드');
    expect(screen('zzz없는')).toMatchObject({ groups: [], empty: { title: '찾는 아이템이 없습니다', description: '"zzz없는"' } });
    expect(screen('매직 모너크').empty).toBeUndefined();
    expect(screen('스로잉 액스').empty?.title).toBe('쓸모있는 옵션 없음'); // 노멀 규칙은 있지만 성립 안 함
    expect(appraiseScreen(catalog, { query: '크리스탈 소드', rules: [], notes: [], mode: 'ko' }).empty).toEqual({ title: '크리스탈 소드', description: '기준 없음' });
  });
});

describe('상위 종류 이름으로 검색', () => {
  const titles = (q: string) => screen(q).groups.filter((g) => g.kind === 'item').map((g) => g.header.title);
  const ruleIds = (q: string) => screen(q).groups.flatMap((g) => g.items.map((x) => `${g.key}/${x.key}`));
  it.each(['방패', '쉴드', 'shield'])('%s: 일반·팔라딘·부두 머리·마도서의 규칙이 모두 나온다', (q) => {
    const s = screen(q);
    expect(s.empty).toBeUndefined();
    // 약어(쉴드)는 이름이 맞는 베이스(라지 쉴드…)가 뒤에 더 붙는다
    const typeGroups = s.groups.filter((g) => g.key.startsWith('type:'));
    expect([...new Set(typeGroups.map((g) => g.header.title.replace(/( \(\d+종\))? · .*$/, '')))].sort()).toEqual(['마도서', '방패', '부두 머리', '팔라딘 방패']);
    expect(ruleIds(q)).toEqual(expect.arrayContaining(['팔라딘 방패', '부두 머리', '마도서'].flatMap(ruleIds)));
    expect(ruleIds(q)).toContain('type:shie:magic/magic-shield-4os~1.1');
  });
  it('네크 방패·물병 = 부두 머리, 방패 검색 순서는 그대로', () => {
    const titles = (q: string) => screen(q).groups.map((g) => g.header.title);
    for (const q of ['네크 방패', '네크방패', '물병']) expect(titles(q)[0], q).toBe('부두 머리 · 매직');
    expect(titles('매직 방패')).toEqual(['방패 · 매직', '팔라딘 방패 (6종) · 매직', '부두 머리 · 매직', '마도서 · 매직']);
  });
  it('등급 + 방패: 그 등급만', () => {
    // 약어(쉴드)는 이름이 맞는 베이스(스몰 쉴드…)가 전처럼 뒤에 붙는다
    for (const q of ['매직 방패', '매직쉴드']) expect(titles(q).slice(0, 4), q).toEqual(['방패 · 매직', '팔라딘 방패 (6종) · 매직', '부두 머리 · 매직', '마도서 · 매직']);
    expect(screen('매직 방패').groups.every((g) => g.items.length > 0)).toBe(true);
    // 어디에도 규칙이 없으면 같은 안내를 하위 종류마다 되풀이하지 않는다
    expect(titles('크래프트 방패')).toEqual(['방패 · 크래프트']);
  });
  it.each(['투창', '재벌린'])('%s: 아마존 투창 규칙', (q) => {
    // 빈 '투창 · 매직' 묶음은 없다. 베이스 '재벌린' 은 전처럼 뒤에
    expect(titles(q).filter((x) => x !== '재벌린 · 매직')).toEqual(['아마존 투창 · 매직', '아마존 투창 · 레어']);
    expect(ruleIds(q)).toEqual(ruleIds('아마존 투창'));
  });
  it.each(['매직 투창', '매직 재벌린'])('%s: 매직 아마존 투창 규칙만', (q) => {
    expect(titles(q).filter((x) => x !== '재벌린 · 매직')).toEqual(['아마존 투창 · 매직']);
    expect(ruleIds(q)).toEqual(ruleIds('매직 아마존 투창'));
  });
  it('레어 투창: 규칙이 있는 아마존 투창만, 일반 투창의 사용 안 함 안내는 없다', () => {
    expect(titles('레어 투창')).toEqual(['아마존 투창 · 레어']);
  });
  it.each(['클로', '클러', '매직 클로', '노멀 클러', '상급 클로'])('%s: 제목이 겹치지 않는다', (q) => {
    const all = titles(q);
    expect(new Set(all).size).toBe(all.length);
  });
  it('클로: 두 종류(h2h·h2h2)에 성립하는 규칙을 잃지 않는다', () => {
    const merged = quickAppraise(catalog, userRules, '클로').groups;
    for (const typeCode of ['h2h', 'h2h2'])
      for (const g of merged) {
        const ids = appraise(catalog, userRules, { typeCode, quality: g.quality }).rules.filter((r) => r.check.ok).map((r) => r.rule.id);
        expect(g.hits.map((h) => h.rule.id), `${typeCode} ${g.quality}`).toEqual(expect.arrayContaining(ids));
      }
    expect(titles('클로')).toEqual(['클로 · 매직', '클로 · 레어', '클로 · 노멀']);
  });
  it('클로: 좁은 종류에 없는 규칙도 합친다', () => {
    const rule: Rule = { ...userRules[0]!, id: 'katar-only', target: { types: ['h2h'], bases: ['ktr'], qualities: ['normal'] }, wanted: [], extras: undefined, sockets: undefined, defense: undefined };
    const { groups } = quickAppraise(catalog, [...userRules, rule], '클로');
    expect(groups.filter((g) => g.quality === 'normal')).toHaveLength(1);
    expect(groups.find((g) => g.quality === 'normal')!.hits.map((h) => h.rule.id)).toContain('katar-only');
  });
  it('하위 종류에만 규칙이 있으면 "규칙이 없다" 대신 검색할 종류를 알려 준다', () => {
    expect(screen('방어구').empty).toEqual({ title: '더 좁은 종류로 검색하세요', description: '규칙이 있는 종류: 투구 · 갑옷 · 방패 · 장갑 · 허리띠 · 신발' });
    const magic = itemGroup(screen('매직 방어구').groups).empty!;
    expect(magic).toMatchObject({ title: '더 좁은 종류로 검색하세요', description: '규칙이 있는 종류: 투구 · 갑옷 · 방패 · 장갑' });
    // 안내한 이름으로 찾으면 실제로 결과가 있다
    for (const name of magic.description!.split(': ')[1]!.split(' · ')) expect(screen(`매직 ${name}`).groups.some((g) => g.items.length), name).toBe(true);
  });
  it('근접 무기로 찾기: 매직·레어, 매직 무기 안내는 근접 무기를 앞에 더하고 나머지 종류는 그대로 (사용자 2026-12-28)', () => {
    const titles = (q: string) => itemGroup(screen(q).groups).items.map((x) => x.title);
    for (const q of ['매직 근접', '매직 근접 무기', '매직근접', '근접 매직']) expect(titles(q), q).toEqual(['크루얼 퀴크니스', '에테 내회', '풀스옵']);
    expect(titles('레어 근접')).toEqual(['풀스', '극증']);
    expect(screen('매직 무기').groups[0]!.empty!.description).toBe('규칙이 있는 종류: 근접 무기 · 단검 · 검 · 도끼 · 곤봉 · 철퇴 · 망치 · 셉터 · 원드 · 지팡이 · 활 · 쇠뇌 · 투창 · 오브 · 클로');
  });
  it('투구 · 활 · 창: 자기 규칙 먼저, 그 뒤에 하위 종류 (사용자 2026-12-24)', () => {
    const codes = (q: string) => [...new Set(quickAppraise(catalog, userRules, q).groups.map((g) => g.item.code))];
    expect(['투구', '활', '창'].map(codes)).toEqual([['helm', 'phlm', 'pelt', 'circ'], ['bow', 'abow'], ['spea', 'aspe']]);
    // 하위 종류에만 있는 규칙이 없는 종류는 그대로
    expect(['검', '도끼', '갑옷', '주얼'].map(codes)).toEqual([['swor'], ['axe'], ['tors'], ['jewl']]);
    expect(titles('매직 투구')).toEqual(['투구 · 매직', '바바리안 투구 · 매직', '드루이드 투구 · 매직', '써클릿 · 매직']);
    expect(titles('에테 매직 투구')).toEqual(titles('매직 투구'));
    expect(titles('노멀 창')).toEqual(['창 · 노멀', '아마존 창 (1종) · 노멀']);
  });
  it('창에는 투창이 나오지 않고, 투창·자벨린으로 찾으면 나온다 (사용자 2026-12-31)', () => {
    for (const q of ['매직 창', '에테 매직 창']) {
      expect(titles(q), q).toEqual(['창 · 매직']);
      expect(itemGroup(screen(q).groups).empty, q).toMatchObject({ mark: '기준 없음' });
    }
    for (const q of ['매직 투창', '매직 자벨린']) expect(titles(q), q).toEqual(['아마존 투창 · 매직']);
  });
  it('하위 종류의 규칙을 잃지도, 상위에 이미 보인 규칙을 되풀이하지도 않는다', () => {
    const ids = (q: string) => quickAppraise(catalog, userRules, q).groups.flatMap((g) => g.hits.map((h) => `${g.quality}:${h.rule.id}`));
    for (const [q, subs] of [['투구', ['바바리안 투구', '드루이드 투구', '써클릿']], ['활', ['아마존 활']], ['창', ['아마존 창']]] as const) {
      const all = ids(q);
      expect(all, q).toEqual(expect.arrayContaining(subs.flatMap(ids)));
      expect(new Set(all).size, q).toBe(all.length);
    }
    // 레어 아마존 창은 일반 창과 같은 규칙뿐이라 따로 묶지 않고, 아마존 활은 활 스킬이 필수라 따로 묶는다
    expect(ids('레어 아마존 창').length).toBeGreaterThan(0);
    expect(titles('레어 창')).not.toContain('아마존 창 · 레어');
    expect(titles('레어 활')).toEqual(['활 · 레어', '아마존 활 · 레어']);
  });
  it('빈 하위 종류 묶음은 나오지 않고, 어디에도 없으면 안내 하나만', () => {
    expect(titles('크래프트 투구')).toEqual(['투구 (1종) · 크래프트']);
    expect(titles('크래프트 창')).toEqual(['창 · 크래프트']);
    expect(itemGroup(screen('크래프트 창').groups).items).toEqual([]);
    // 만들 수 없는 크래프트는 빈 묶음 대신 조합법이 없다고 (사용자 2026-12-26)
    expect(screen('크래프트 활').groups).toEqual([]);
    expect(screen('크래프트 활').empty?.title).toBe('조합법 없음');
  });
});

describe('runewords', () => {
  it('죽숨: runes, sockets, bases, copy action', () => {
    const g = screen('죽숨').groups[0]!;
    expect(g.kind).toBe('runewords');
    expect(g.header.title).toBe('룬워드');
    const rw = g.items[0]!;
    expect(rw.title).toBe('죽어가는 자의 숨결');
    expect(rowsOf(section(rw.detail, 'runes'))).toEqual([['룬', ['벡스', '헬', '엘', '엘드', '조드', '에드']]]);
    expect(section(rw.detail, 'sockets')!.rows[0]!.tags!.map((t) => [t.text, t.tone])).toEqual([
      ['6소켓', 'socket'],
      ['무기', 'itemType'],
    ]);
    // 뼈대는 조건이 같은 베이스끼리: 등급 + 필수
    expect(section(rw.detail, 'bases')!.rows.find((r) => r.tags?.some((x) => x.text === '콜로서스 블레이드'))?.children?.[0]).toMatchObject({ text: '필수', value: '노멀 에테 + 6소켓' });
    expect(rw.actions).toEqual([{ id: 'copy', label: '룬 순서 복사', payload: '벡스 헬 엘 엘드 조드 에드' }, expect.objectContaining({ id: 'open' })]);
  });
  const kinds = (q: string) => screen(q).groups.map((g) => g.kind);
  it('이름·약어가 정확히 맞으면 맨 앞', () => {
    // '돌' 은 룬의 정식 이름이기도 해서 룬 줄만 그 앞에 온다
    const late = (catalog.data.runewords ?? []).flatMap((rw) => [rw.name.ko, rw.name.en, ...runewordAliases(rw)].filter((n) => kinds(n).find((k) => k !== 'runes') !== 'runewords'));
    expect(late).toEqual([]);
  });
  it('일부만 맞은 룬워드는 다른 결과 뒤', () => {
    for (const q of ['오브', '핸드', '하트', '라이온', 'sc', '찬란']) {
      const k = kinds(q);
      expect(k.length, q).toBeGreaterThan(1);
      expect(k.indexOf('runewords'), q).toBe(k.length - 1);
    }
    expect(screen('오브').groups[0]!.header.title).toBe('오브 · 매직');
    expect(screen('sc').groups[0]!.header.title).toBe('작은 부적');
  });
  it('입력하다 만 룬워드 이름은 이름 일부만 맞은 세트·유니크보다 앞', () => {
    for (const q of ['수수', '참나무']) expect(kinds(q)[0], q).toBe('runewords');
    expect(screen('수수').groups.map((g) => g.header.title)).toEqual(['룬워드', '나즈의 수수께끼 · 세트']);
    expect(kinds('스피')).toContain('runewords');
  });
});

describe('레어 반지 details', () => {
  const items = () => itemGroup(screen('레어 반지').groups).items;
  it('전투링: weighted sum only → no core row (formula in subtitle, calculation in notes)', () => {
    const it = items().find((x) => x.title.startsWith('전투링'))!;
    expect(it.subtitle).toBe('힘+민+피÷3+어레÷5+민뎀×1.5 70↑');
    expect(section(it.detail, 'core')).toBeUndefined();
    expect(section(it.detail, 'notes')!.rows[0]!.text).toMatch(/^계산:/);
  });
});

describe('pinned type notes', () => {
  it('"제목 — 가 / 나" → head + items; other notes untouched', () => {
    expect(noteOutline('사용처 — 가: 1 / 나: 2.')).toEqual({ head: '사용처', items: ['가: 1', '나: 2'] });
    expect(noteOutline('그레이터 탤런 / 루닉 탤런 류 선호.')).toEqual({ head: '그레이터 탤런 / 루닉 탤런 류 선호', items: [] });
    expect(noteOutline('레어 벨트: 밀림 — 패힛 벨트 정도여야 값어치.').items).toEqual([]);
  });
});

describe('종류 이름이 베이스 이름과 같은 무기', () => {
  it('노말 원드: 2소켓이 안 되는 베이스 원드 하나가 아니라 원드 종류 전체로 찾는다 (완드는 별칭)', () => {
    for (const q of ['노말 원드', '노말 완드']) {
      const g = itemGroup(screen(q).groups);
      expect(g.header.title, q).toBe('원드 · 노멀');
      expect(g.items.map((x) => x.key), q).toEqual(['normal-wand-spear3']);
    }
  });
});

describe('extras dedupe', () => {
  it('레어 뚜껑 질딘 PK: 렙당어레·2소켓은 필수, 선호는 패힛·피', () => {
    const it = itemGroup(screen('레어 뚜껑').groups).items.find((x) => x.title === '질딘 PK')!;
    expect(it.subtitle).toBe('방상 200 + 렙당어레 + 2소켓 + 내회 + 에테');
    expect(rowsOf(section(it.detail, 'extras'))).toEqual([['선호', ['패힛 10', '피 40']]]);
  });
  it('combos made of options already listed alone are dropped', () => {
    const arLevel = { stat: 'item_tohitpercent_perlevel', min: 1 };
    const fhr = { stat: 'item_fastergethitrate', min: 10, best: 10 };
    const sockets = { min: 2 };
    const rules = expandRules([{
      id: 'combo-dedupe',
      target: { types: ['helm'], qualities: ['rare'] },
      wanted: [{ stat: 'item_armor_percent', min: 200, best: 200 }],
      tier: 'A',
      use: '질딘 PK',
      extras: [
        { tier: 'A', any: [{ wanted: [arLevel, fhr] }, { wanted: [arLevel], sockets }, { wanted: [arLevel, fhr], sockets }] },
        { tier: 'A', any: [arLevel, fhr, { sockets }] },
      ],
    }]);
    const it = itemGroup(appraiseScreen(catalog, { query: '레어 뚜껑', rules, notes: [], mode: 'ko' }).groups).items.find((x) => x.title === '질딘 PK')!;
    expect(rowsOf(section(it.detail, 'extras'))).toEqual([['선호', ['렙당어레', '패힛 10', '2소켓']]]);
  });
  it('a combo whose parts are not all listed alone stays (공속 40 + 칼날 방패)', () => {
    const tags = appraiseScreen(catalog, { query: '매직 클러', rules: comboRules, notes: [], mode: 'ko' }).groups.flatMap((g) => g.items).flatMap((x) => (section(x.detail, 'extras')?.rows ?? []).flatMap((r) => (r.tags ?? []).map((t) => t.text)));
    expect(tags).toContain('공속 40 + 칼날 방패 3↑');
  });
  it('같은 종류끼리의 조합도 태그 하나로 (노말 원드: 이빨은 골렘 숙련과 함께일 때만)', () => {
    const it = itemGroup(screen('노말 원드').groups).items[0]!;
    expect(rowsOf(section(it.detail, 'extras'))).toEqual([
      ['선호 스태프', ['노화 3↑', '뼈 영혼 3↑', '골렘 숙련 3↑', '뼈 영혼 3↑ + 골렘 숙련', '이빨 3↑ + 골렘 숙련', '점토 골렘 3↑ + 골렘 숙련 3↑']],
    ]);
  });
});

describe('core row', () => {
  it('스태프 모드 스킬은 글자 없이, 출처는 정확한 명칭에만 (모든 종류 공통)', () => {
    const tags = ['노말 드루 뚜껑', '노말 셉터', '노말 원드', '매직 클러'].flatMap((q) => screen(q).groups.flatMap((g) => g.items)).flatMap((x) => (section(x.detail, 'core')?.rows ?? []).flatMap((r) => r.tags ?? []));
    expect(tags.filter((t) => t.text.startsWith('스태프'))).toEqual([]);
    expect(tags.find((t) => t.text === '회오리바람 3↑')?.full).toMatch(/^스태프: /);
  });
  it('매직 뚜껑 극딮: one line, prefix/suffix as affix (no text label), rare kinds keep the label', () => {
    const it = itemGroup(screen('매직 뚜껑').groups).items.find((x) => x.title === '극딮 뚜껑')!;
    const tags = section(it.detail, 'core')!.rows[0]!.tags!;
    expect(tags.map((t) => [t.text, t.affix])).toEqual([
      ['방상 200', 'prefix'],
      ['내회', 'suffix'],
      ['라르주크 2소켓', undefined],
      ['에테', undefined],
      ['방어 711↑', undefined],
    ]);
    expect(tags[0]!.full).toMatch(/^접두: /);
  });
});

describe('defense table', () => {
  it('매직 뚜껑 극딮: per-base final defense, high first, below the bar muted', () => {
    const it = itemGroup(screen('매직 뚜껑').groups).items.find((x) => x.title === '극딮 뚜껑')!;
    const s = section(it.detail, 'defense')!;
    expect(s.look).toBe('table');
    expect(s.rows.slice(0, 4).map((r) => [r.text, r.value, r.tone])).toEqual([
      ['코로나', '747', undefined],
      ['스파이어드 헬름', '720', undefined],
      ['본 비지즈', '711', undefined],
      ['자이언트 칸크', '696', 'muted'],
    ]);
  });
  it('base search: no table', () => {
    const it = itemGroup(screen('매직 코로나').groups).items.find((x) => x.title === '극딮 뚜껑')!;
    expect(section(it.detail, 'defense')).toBeUndefined();
  });
});

describe('crafted rules', () => {
  it('shows the craft family with the required options, total value for fixed + affix', () => {
    const rule: Rule = {
      id: 'c', target: { types: ['amul'], qualities: ['crafted'], crafts: ['caster'] }, tier: 'A',
      wanted: [{ stat: 'item_fastercastrate', min: 20, best: 20 }, { stat: 'maxmana', min: 20 }],
    };
    const g = itemGroup(appraiseScreen(catalog, { query: '크래프트 목걸이', rules: [rule], notes: [], mode: 'ko' }).groups);
    const core = section(g.items[0]!.detail, 'core')!;
    expect(core.rows[0]!.tags!.map((x) => x.text)).toEqual(['캐스터', '패캐 20', '마나 20↑']);
    expect(core.rows[0]!.tags![0]!.full).toBe('캐스터 크래프트');
  });
  it('크랩 목걸이: 광패아뮬은 직업별 조합을 한 묶음으로 + 삥 아뮬', () => {
    const g = itemGroup(screen('크랩 목걸이').groups);
    const rows = (use: string, role: Section['role']) => section(g.items.find((x) => x.title === use)!.detail, role)!.rows.map((r) => [r.text, ...(r.tags ?? []).map((y) => y.text)]);
    expect(g.items.map((x) => x.title)).toEqual(['광패아뮬', '삥 아뮬']);
    expect(rows('광패아뮬', 'core')).toEqual([['필수', '캐스터'], ['다음 중 하나', '바바 2 + 패캐 15~20', '어쌔 2 + 패캐 17~20', '아마·드루 2 + 패캐 19~20', '네크·팔라·소서·악술 2 + 패캐 20']]);
    expect(rows('광패아뮬', 'extras')).toEqual([['선호', '라회 9↑ (10)', '중감 75', '힘 30', '민 20', '피 60']]);
    expect(rows('삥 아뮬', 'core')[0]!.slice(1)).toEqual(['캐스터', '마흡 (8)', '삥 80']);
    expect(rows('삥 아뮬', 'extras')[0]!.slice(1)).toEqual(['바바리안 기술 2', '힘 30', '민 20', '패캐 17↑ (20)', '라흡 6']);
  });
  it('크랩 벨트: required + preferred options, one tag per option', () => {
    const g = itemGroup(screen('크랩 벨트').groups);
    expect(g.items.map((x) => x.title)).toEqual(['상악 벨트', '패캐 벨트']);
    const [ow, caster] = g.items;
    // 상악 벨트의 필수를 모두 포함하는 삥 벨트는 그 카드의 다른 용도로
    expect(section(ow!.detail, 'use')!.rows.map((r) => r.text)).toEqual(['상악 벨트', '삥 벨트']);
    expect(useTexts(ow!.card!)).toEqual([['삥 벨트', '상악 10 · 라흡 3 · 패힛 24 · 삥 80']]);
    expect(rowsOf(section(ow!.detail, 'core'))).toEqual([['필수', ['블러드', '상악 10', '패힛 24']]]);
    const tags = (x: typeof ow, role: Section['role']) => section(x!.detail, role)!.rows[0]!.tags!.map((y) => y.text);
    expect(tags(ow, 'extras')).toEqual(['힘 20↑ (30)', '피 40↑ (80)', '파레 20↑ (30)', '라레 20↑ (30)', '콜레 20↑ (30)', '포레 20↑ (30)', '라흡 3', '방상 200']);
    expect(tags(caster, 'core')).toEqual(['캐스터', '패힛 17↑ (24)']);
    expect(tags(caster, 'extras')).toEqual(['패캐 10', '힘 20↑ (30)', '피 50↑ (60)', '삥 80', '파레 30', '라레 30', '콜레 30', '포레 30', '중감 25']);
  });
  it('크랩 장갑: 강타장', () => {
    const g = itemGroup(screen('크랩 장갑').groups);
    expect(g.items.map((x) => x.title)).toEqual(['강타장', '원소마', '자벨마', '레지 장갑', '넉백장']);
    const tags = (role: Section['role'], n = 0) => section(g.items[n]!.detail, role)!.rows[0]!.tags!.map((y) => y.text);
    expect(tags('core')).toEqual(['블러드', '강타 10', '공속 20']);
    expect(tags('extras')).toEqual(['힘 15', '민 15', '피 20', '파레 30', '라레 30', '콜레 30', '포레 30']);
    expect([tags('core', 1), tags('extras', 1)]).toEqual([['캐스터', '마상 3', '활과 쇠뇌 기술 2', '공속 20'], ['힘 15', '민 15', '라흡 3', '라레 30', '파레 30', '콜레 30', '포레 30', '중감 25', '빙감']]);
    expect([tags('core', 2), tags('extras', 2)]).toEqual([['캐스터', '마상 3', '투창과 창 기술 2', '공속 20'], ['라레 30', '파레 30', '콜레 30', '포레 30', '힘 15', '민 15', '마흡 3', '빙감']]);
    expect([tags('core', 3), tags('extras', 3)]).toEqual([['캐스터', '마상 3', '레지 3줄'], ['빙감']]);
    expect([tags('core', 4), tags('extras', 4)]).toEqual([['히트파워', '공속 20'], ['민 15', '힘 15', '지속 효과와 마법 기술 2', '파레 30', '라레 30', '콜레 30', '포레 30']]);
  });
  it('크랩 신발: 레지·라회·삥 부츠', () => {
    const g = itemGroup(screen('크랩 신발').groups);
    const tags = (use: string, role: Section['role']) => section(g.items.find((x) => x.title === use)!.detail, role)!.rows[0]!.tags!.map((y) => y.text);
    expect(g.items.map((x) => x.title).sort()).toEqual(['라회 부츠', '레지 부츠', '마쟁 신발 · 마나 신발', '삥 부츠']);
    expect([tags('마쟁 신발 · 마나 신발', 'core'), tags('마쟁 신발 · 마나 신발', 'extras')]).toEqual([['캐스터', '라레 40', '달려 30'], ['파레 40', '포레 40', '중감 25', '패힛 10', '민 9', '마나 60', '빙감']]);
    expect([tags('레지 부츠', 'core'), tags('레지 부츠', 'extras')]).toEqual([['블러드', '레지합 80↑ (120)', '달려 30'], ['라레 30↑ (40)', '파레 30↑ (40)', '포레 30↑ (40)']]);
    expect([tags('라회 부츠', 'core'), tags('라회 부츠', 'extras')]).toEqual([['블러드', '라회 15', '달려 30', '패힛 10'], ['라레 40', '파레 40', '포레 40', '라흡 3']]);
    expect([tags('삥 부츠', 'core'), tags('삥 부츠', 'extras')]).toEqual([['블러드', '레지합(라레·콜레·포레) (120)', '달려 30', '삥 80'], ['민 9', '매찬 25']]);
  });
  it('크랩 뚜껑: 블러드 아메트', () => {
    const g = itemGroup(screen('크랩 뚜껑').groups);
    expect(g.items).toHaveLength(1);
    const tags = (role: Section['role']) => section(g.items[0]!.detail, role)!.rows[0]!.tags!.map((y) => y.text);
    expect(tags('core')).toEqual(['블러드', '렙당어레', '2소켓']);
    expect(tags('extras')).toEqual(['패힛 10', '피 40↑ (60)', '방상 200', '중감 25', '치타 8↑ (10)']);
  });
});

describe('줄임말 검색', () => {
  it('상악벨트: 크래프트 허리띠에 그 규칙만, 참고는 그대로. 조합법은 뒤에', () => {
    const r = screen('상악벨트');
    expect(r.empty).toBeUndefined();
    expect(r.groups.map((g) => g.header.title)).toEqual(['허리띠 · 크래프트', '크래프트 조합법']);
    expect(r.groups[0]!.items.map((x) => x.title)).toEqual(['상악 벨트']);
    // 전체 검색의 같은 줄과 필수·선호가 같다 (거기에는 다른 용도인 삥 벨트가 더 있다)
    const full = itemGroup(screen('크랩 허리띠').groups).items.find((x) => x.title === '상악 벨트')!;
    expect(slotTexts(r.groups[0]!.items[0]!.card!)).toEqual(slotTexts(full.card!));
    expect(useTexts(r.groups[0]!.items[0]!.card!)).toEqual([]);
  });
  it('룬워드 이름은 룬워드 결과만 (뼈대 규칙이 거기 있음)', () => {
    expect(screen('죽숨').groups.map((g) => g.kind)).toEqual(['runewords']);
  });
  it('크래프트 줄임말에는 그 계열·부위 조합법이 붙는다', () => {
    const recipes = (q: string) => screen(q).groups.filter((g) => g.kind === 'crafts').flatMap((g) => g.items.map((x) => x.title));
    expect(recipes('상악 벨트')).toEqual(['블러드 허리띠']);
    expect(recipes('강타장')).toEqual(['블러드 장갑']);
    expect(recipes('블러드 강타장')).toEqual(['블러드 장갑']);
    expect(screen('블러드 강타장').groups.map((g) => g.kind)).toEqual(['item', 'crafts']);
    expect(recipes('넉백장')).toEqual(['히트파워 장갑']);
    expect(recipes('광패아뮬')).toEqual(['캐스터 목걸이']);
    // 크래프트가 아닌 줄임말, 줄임말이 아닌 아이템 검색에는 안 붙는다
    expect([recipes('레어 삥벨트'), recipes('상악 클러'), recipes('벨트')]).toEqual([[], [], []]);
  });
  it('계열 + 부위는 조합법만', () => {
    const kinds = (q: string) => screen(q).groups.map((g) => g.kind);
    expect(kinds('블러드 벨트')).toEqual(['crafts']);
    expect(kinds('캐스터 목걸이')).toEqual(['crafts']);
  });
});

describe('PK 클러 베이스 (사용자 2026-12-20)', () => {
  const rows = (query: string) =>
    screen(query).groups.find((g) => g.header.title.endsWith('· 노멀'))!.items.map((i) => [i.title, rowsOf(section(i.detail, 'extras')).flatMap(([, tags]) => tags)]);
  const uses = (query: string) => screen(query).groups.find((g) => g.header.title.endsWith('· 노멀'))!.items.flatMap((i) => [...section(i.detail, 'use')!.rows.map((r) => r.text)]);
  it('PK 규칙은 혼돈·역병 카드의 다른 용도로 따로 남고, 선호 옵션도 자기 것이 남는다', () => {
    expect(uses('PK 클러')).toEqual(['PK · 혼돈', 'PK 트랩씬 · 혼돈', 'PK 무기막기 · 혼돈', 'PK 버프 · 역병']);
    expect(rows('PK 클러')[0]).toEqual(['PK · 혼돈', ['번개 파수기', '무기 막기', '그림자 달인 3↑', '칼날 방패']]);
    expect(rows('혼돈 클러')[0]).toEqual(['혼돈', ['번개 파수기', '무기 막기', '칼날 방패']]);
  });
  it('증어레 참고 문구는 PK 줄마다 한 번만', () => {
    for (const i of screen('PK 클러').groups.find((g) => g.header.title.endsWith('· 노멀'))!.items) {
      const notes = JSON.stringify(section(i.detail, 'notes'));
      expect(notes.split('증어레가 붙으면').length - 1, i.title).toBe(1);
    }
  });
  it('수웨이야에는 혼돈만, 탤런에는 PK 도', () => {
    const titles = uses;
    expect(titles('노멀 수웨이야')).toContain('혼돈');
    expect(titles('노멀 수웨이야').filter((x) => x.includes('PK'))).toEqual([]);
    for (const q of ['노멀 그레이터 탤런', '노멀 루닉 탤런']) expect(titles(q).filter((x) => x.includes('PK')), q).toHaveLength(4);
  });
});

describe('초성 한 글자 = 빈 검색 화면 (사용자 2026-12-24)', () => {
  it('ㅁ·ㅂ·ㄹ: 결과·제안 없이 빈칸과 같은 화면', () => {
    for (const q of ['ㅁ', 'ㅂ', ' ㄹ ']) expect(screen(q), q).toEqual({ ...screen(''), query: q });
  });
  it('완성된 한 글자·룬 이름·초성 두 글자는 전처럼 검색', () => {
    for (const q of ['마', '조', 'ㅁㄴ']) expect(screen(q).groups.length, q).toBeGreaterThan(0);
    for (const q of ['엘', '룸']) expect(screen(q).groups.some((g) => g.key === 'runes'), q).toBe(true);
  });
});
