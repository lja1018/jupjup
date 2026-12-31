import { bundledCatalog } from '@jupjup/core/bundled';
import type { DisplayMode, TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import { comboRules } from './combo-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { compareRows, slotRow, slotTexts, useTexts } from './card-text.test-helper';
import { cardCopies } from './item-card';
import type { Card, CardBlock } from './layout';

const catalog = bundledCatalog();
const group = (query: string, key: string, mode: DisplayMode = 'ko', rules = userRules) =>
  appraiseScreen(catalog, { query, rules, notes: notes as TypeNote[], mode }).groups.find((g) => g.key === key)!;
/** 그림 옆 줄·작은 글자까지 펼친 조각 (보이는 순서) */
const laid = (c: Card): CardBlock[] =>
  c.blocks.flatMap((b): CardBlock[] =>
    b.kind === 'image' ? [b, ...(b.beside ?? []).map((line): CardBlock => ({ kind: 'line', line }))]
    : b.kind === 'small' ? b.rows.map((x): CardBlock => (x.items.length === 1 && x.items[0]!.tone === 'text' ? { kind: 'line', line: x.items[0]! } : { kind: 'flow', ...x }))
    : [b]);
const lines = (c: Card, tone: string) => laid(c).flatMap((b) => (b.kind === 'line' && b.line.tone === tone ? [b.line.text] : []));
const memo = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));
const table = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'table' ? [b] : []))[0]!;
const flow = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'flow' ? b.items.map((x) => x.text) : []));

describe('레어 반지', () => {
  const g = group('레어 반지', 'type:ring:rare');
  const card = (title: string) => g.items.find((x) => x.title.startsWith(title))!.card!;

  it('전체 비교: 용도별 필수 + 공통 선호 한 번', () => {
    const c = g.compare!.card;
    expect(lines(c, 'name')).toEqual(['레어 반지']);
    expect(table(c).head).toBeUndefined();
    expect(table(c).rows.map((r) => r.map((x) => x.text))).toEqual([
      ['패캐마흡링', '패캐 10', '마흡 4↑'],
      ['체라링', '패캐 10', '체라 8%'],
      ['듀얼링', '라흡 5↑', '마흡 4↑'],
      ['패캐링', '패캐 10'],
      ['전투링', '합계 70점↑'],
    ]);
    expect(flow(c)).toEqual(['올레 11', '단일레지 30', '마나 90', '힘 20', '민 15', '피 40', '어레 150↑']);
  });

  it('카드: 그림 → 이름 → 필수·선호 표 → 다른 용도 → 메모 (어느 용도 것인지 앞에)', () => {
    const c = card('패캐링');
    expect(c.blocks.map((b) => b.kind)).toEqual(['image', 'slots', 'uses', 'notes']);
    expect(lines(c, 'name')).toEqual(['반지 · 패캐링']);
    expect(memo(c)).toEqual(['패캐마흡링: 자벨마 주 사용', '패캐마흡링: 레지는 파레·라레 선호', '체라링: PK 어쌔·슴딘 스턴락', '체라링 — 연쇄 번개 8%: 레벨 무관']);
    expect(g.items.map((x) => [x.title, x.accessories.map((a) => a.text)])).toEqual([['패캐링', ['+2']], ['듀얼링 · 밀리 캐릭', []], ['전투링 · 민뎀링 · PK 밀리', []]]);
  });

  it('전투링: 점수 풀이를 줄로 보여 주고 같은 내용의 계산 문장은 뺀다', () => {
    const c = card('전투링');
    expect(lines(c, 'required')).toEqual(['합계 70점↑']);
    expect(lines(c, 'preferred')).toEqual(['힘·민 1 = 1점', '피 3 = 1점', '어레 5 = 1점', '민뎀 1 = 1.5점']);
    expect(memo(c).some((x) => x.startsWith('계산'))).toBe(false);
    expect(memo(c)).toHaveLength(2);
  });

  it('복사할 이름: 값 없는 정식 이름, 중복 없이', () => {
    expect(cardCopies(card('패캐링')).map((x) => x.copy)).toEqual(expect.arrayContaining(['반지', '시전 속도', '모든 저항', '힘', '민첩', '생명력', '마나']));
  });

  it('영어는 공식 문구', () => {
    const en = group('레어 반지', 'type:ring:rare', 'en');
    expect(slotRow(en.items.find((x) => x.title === '패캐링')!.card!, '접미 최대 3개')![0]).toBe('+10% Faster Cast Rate');
  });
});

describe('매직 클러 (조합이 여럿인 규칙)', () => {
  const g = group('매직 클러', 'type:h2h2:magic', 'ko', comboRules);

  it('접두를 여러 용도가 함께 쓰면 접두별 묶음 (조건 → 용도), 공통 선호 묶음 없음', () => {
    const c = g.compare!.card;
    expect(table(c).head).toBeUndefined();
    const rows = compareRows(c);
    // 접두는 묶음 제목으로 한 번씩만
    for (const prefix of ['그림자 단련 3', '암살자 2', '덫 3', '접두 없음']) expect(rows.filter((r) => r[0] === prefix), prefix).toHaveLength(1);
    expect(rows).toContainEqual(['공속 40   정신 폭발 3   2소켓(L)', 'PK']);
    expect(rows).toContainEqual(['번개 파수기 3   2소켓(L) *', '사냥 극뎀 클러']);
    expect(flow(c)).toEqual([]);
    expect(lines(c, 'hint')).toEqual(['* 다른 옵션 하나가 더 필요']);
  });

  it('병기 모드: 비교 표는 한글만, 영문은 정확한 명칭과 용도별 카드에', () => {
    for (const [query, key] of [['매직 클러', 'type:h2h2:magic'], ['레어 반지', 'type:ring:rare'], ['유니크 주얼', 'type:jewl:unique']] as const) {
      const [ko, both] = [group(query, key)?.compare?.card, group(query, key, 'both')?.compare?.card];
      const texts = (c?: Card) => c && [lines(c, 'name'), table(c).rows.map((r) => r.map((x) => x.text)), flow(c)];
      expect(texts(both), query).toEqual(texts(ko));
    }
    const both = group('매직 클러', 'type:h2h2:magic', 'both', comboRules);
    expect(table(both.compare!.card).rows[0]![0]).toMatchObject({ text: '그림자 단련 3', full: expect.stringContaining('Shadow Disciplines') });
    expect(table(group('매직 클러', 'type:h2h2:magic', 'en', comboRules).compare!.card).rows[0]![0]!.text).toContain('Shadow Disciplines');
  });

  it('병기 모드: 묶음 제목도 한글만', () => {
    const titles = (query: string, mode: DisplayMode) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode }).groups.map((g) => g.header.title);
    for (const q of ['매직 클러', '수수 아칸', '벡스 오움', '작은 부적', '울']) expect(titles(q, 'both'), q).toEqual(titles(q, 'ko'));
    expect(titles('매직 모너크', 'en')).toEqual(['Monarch · Magic']);
  });

  it('병기 모드: 목록의 옵션도 한글만, 아이템 이름은 병기', () => {
    const names = (mode: DisplayMode) => group('매직 클러', 'type:h2h2:magic', mode, comboRules).items.map((x) => [x.title, x.subtitle]);
    expect(names('both')).toEqual(names('ko'));
    const gloves = appraiseScreen(catalog, { query: '유니크 장갑', rules: userRules, notes: notes as TypeNote[], mode: 'both' }).groups[0]!.items[0]!;
    expect(gloves.title).toBe('마수 (Magefist) + 방상 30↑ + 방어 98↑ (업그레이드 후)');
  });

  it('조건부 메모는 어느 옵션 얘기인지 메모에 없을 때만 앞에 붙인다', () => {
    const pk = g.items.find((x) => x.title === 'PK')!.card!;
    expect(memo(pk)).toContain('번개 파수기 3↑: 최고 재료');
    expect(slotTexts(pk)).toEqual([['접두 1개', '암살자 2 [마녀사냥꾼의]'], ['접미 1개', '공속 40 [기민의]'], ['스태프 최대 3개', '정신 폭발 3', '- 번개 파수기'], ['소켓', '2소켓(L)']]);
    expect(pk.blocks.flatMap((b) => (b.kind === 'slots' ? b.rows.at(-1)!.required[0]!.cells.map((x) => x.full) : []))).toEqual(['라르주크: 2소켓']);
    const en = group('매직 클러', 'type:h2h2:magic', 'en', comboRules).items.find((x) => x.title === 'PK')!.card!;
    expect(slotRow(en, '소켓')).toEqual(['Socketed (2)(L)']);
  });

  it('소켓은 소켓 줄, 에테·방어력은 기타 줄', () => {
    const c = appraiseScreen(catalog, { query: '극딮 뚜껑', rules: userRules, notes: [], mode: 'ko' }).groups[0]!.items[0]!.card!;
    expect(slotTexts(c)).toEqual([['접두 1개', '방상 200 [신의]'], ['접미 1개', '내회 [자가 수리의, 회복의]'], ['소켓', '2소켓(L)'], ['기타', '에테   방어 711↑']]);
  });

  it('함께 있어야 하는 후보가 있으면 조합 1개 줄에 하나씩', () => {
    const c = g.items.find((x) => x.title === '사냥 극뎀 클러')!.card!;
    expect(slotRow(c, '조합 1개')).toEqual(['덫 3', '암살자 2 · 공속 40']);
    expect(slotTexts(c).flat().filter((x) => x.startsWith('- '))).toEqual([]);
  });
});

it('함성검: 아이템 색이 바뀌는 후보는 같은 색끼리 한 줄, 색 이름은 앞에 한 번만 (사용자 2026-12-24)', () => {
  const card = (mode: DisplayMode) => group('함성검', 'type:swor:magic', mode).items[0]!.card!;
  const suffix = (mode: DisplayMode) => slotRow(card(mode), '접미 1개')!.map((x) => x.replace(/ \[[^\]]*\]/g, ''));
  for (const mode of ['ko', 'both'] as const)
    expect(suffix(mode)).toEqual([
      'Crystal Red:   라흡   마흡', 'Dark Gold:   힘', 'Crystal Blue:   적중 시 번개 파장   공격 시 번개', 'Light Blue:   공격 시 얼음살',
      'Black:   맥뎀   민뎀', 'Dark Red:   파뎀', 'Dark Blue:   콜뎀', 'Dark Green:   독뎀', 'Dark Yellow:   라뎀   공속 40',
    ]);
  expect(group('함성검', 'type:swor:magic', 'ko').items[0]!.subtitle).toBe('함성 3 + 2소켓 + 다음 중 하나');
  // 접두도 색 이름을 앞에, 색마다 견본 (사용자 2026-12-28)
  expect(slotRow(card('ko'), '접두 1개')).toEqual(['Light Gold:   함성 3 [메아리치는]']);
  const lines = card('ko').blocks.flatMap((b) => (b.kind === 'slots' ? b.rows : [])).flatMap((r) => r.required);
  expect(lines.filter((l) => l.color).every((l) => /^#[0-9a-f]{6}$/.test(l.swatch!))).toBe(true);
  // 색이 바뀌는 접사는 이름을 줄이지 않는다
  expect(lines.flatMap((l) => l.cells).find((c) => c.text === '맥뎀')!.affix).toBe('대학살의, 도살의, 살육의, 도축의');
  expect(suffix('en')).toContain('Crystal Red:   Life stolen per hit   Mana stolen per hit');
  // 메모에도 색 이름을 되풀이하지 않고, 묶인 옵션도 이름을 복사할 수 있다
  expect(memo(card('ko')).join()).not.toMatch(/Crystal|Dark/);
  expect(cardCopies(card('ko')).map((x) => x.text)).toEqual(expect.arrayContaining(['라흡', '공속 40']));
});

it('노말 셉터: 선호가 전부 공통이면 한 번만', () => {
  const g = group('노말 셉터', 'type:scep:normal');
  expect(table(g.compare!.card).rows).toHaveLength(5);
  expect(flow(g.compare!.card)).toHaveLength(11);
});

it('이름은 게임의 등급 색: 매직 파랑, 레어 노랑, 노멀 흰색, 크래프트 주황, 룬워드·유니크 금색', () => {
  const tone = (query: string) => {
    const g = appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups[0]!;
    return [g.compare?.card, g.items[0]?.card, g.empty?.card].flatMap((c) => (c && laid(c).find((b) => b.kind === 'line')) ?? []).map((b) => b.line.tone);
  };
  expect(tone('작은 부적')).toEqual(['magic']);
  expect(tone('매직 그레이터 탤런')).toEqual(['magic', 'magic']);
  expect(tone('매직 신발')).toEqual(['magic']);
  expect(tone('레어 반지')).toEqual(['name', 'name']);
  expect(tone('노말 셉터')).toEqual(['text', 'text']);
  expect(tone('블러드 벨트')).toEqual(['crafted']);
  expect(tone('수수께끼')).toEqual(['unique']);
  expect(tone('마라')).toEqual(['unique']);
});

it('용도가 1개면 전체 비교가 없다', () => {
  const g = appraiseScreen(catalog, { query: '매직 방패', rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.find((x) => x.kind === 'item')!;
  expect(g.items).toHaveLength(1);
  expect(g.compare).toBeUndefined();
});

describe('세트·유니크·룬워드·조합법 카드', () => {
  const cardOf = (query: string, key: string) => {
    const g = group(query, key);
    return g.items[0]?.card ?? g.empty!.card!;
  };
  const first = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups[0]!;

  it('내 기준이 없는 유니크: 이름·요구 레벨 → 베이스 → 옵션, 굴림 수치는 따로 표시', () => {
    const c = first('마라').items[0]!.card!;
    expect(lines(c, 'unique')).toEqual(['마라의 만화경 Lv67']);
    expect(lines(c, 'hint')).toEqual(['목걸이']);
    expect(lines(c, 'text')).toEqual([]);
    const res = c.blocks.flatMap((b) => (b.kind === 'line' && b.line.tone === 'required' && b.line.spans ? [b.line.spans] : []))[0]!;
    expect(res).toEqual([{ text: '모든 저항 ', tone: 'required' }, { text: '+20~30', tone: 'text' }]);
  });

  it('필수는 같은 옵션 줄·방어력 줄에 표시하고 따로 되풀이하지 않는다', () => {
    const c = first('유니크 장갑').items[0]!.card!;
    expect(lines(c, 'unique')).toEqual(['마수 Lv23']);
    // 업글·에테 방어력은 표가 아니라 그림 옆에 단계마다 한 줄 (사용자 2026-12-24)
    expect(lines(c, 'hint')).toEqual(['라이트 건틀릿', '방어 24~25 · 에테 31~33', '업글 배틀 건틀릿 56~71 · 에테 79~101', '업글 크루세이더 건틀릿 80~98 (98↑) · 에테 115~142']);
    expect(c.blocks.some((b) => b.kind === 'table')).toBe(false);
    expect(lines(c, 'text')).toEqual([]);
    expect(lines(c, 'required').filter((x) => x.includes('방어력'))).toEqual(['방어력 +20~30% 증가 (30↑)', '방어력 +10']);
    // 네 저항 조건은 한 줄로 묶인 '모든 저항' 에 한 번만
    const bone = group('유니크 부두 머리', 'type:head:unique').items.find((x) => x.title.startsWith('뼈불길'))!.card!;
    expect(lines(bone, 'required')).toContain('모든 저항 +20~30 (30↑)');
  });

  it('에테 기준은 방어력 줄에, 선호는 같은 옵션 줄 끝에', () => {
    const c = group('유니크 팔라딘 방패', 'type:ashd:unique').items.find((x) => x.title.startsWith('알마'))!.card!;
    expect(lines(c, 'text')).toEqual([]);
    expect(lines(c, 'preferred')).toEqual([]);
    expect(lines(c, 'hint').find((x) => x.startsWith('방어 '))).toMatch(/^방어 [\d~]+ · 에테 \(필수\) [\d~]+/);
    expect(lines(c, 'required')).toEqual(expect.arrayContaining(['성기사 기술 1~2 (2↑)', '피해 +40~75% 증가 (선호 70↑)', '방어력 +180~210% 증가 (선호 200↑)']));
  });

  it('다음 중 하나인 방어 기준도 옵션보다 먼저 되풀이하지 않는다 (그리스월드의 명예)', () => {
    const c = cardOf('그리스월드의 명예', "base:paf:set:Griswold's Honor");
    expect(lines(c, 'hint')).toContain('방어 290~333 (330↑ · 333↑)');
    expect(c.blocks.some((b) => b.kind === 'choice')).toBe(false);
  });

  it('세트·유니크 하나의 카드는 필수·선호를 옵션보다 먼저 쓰지 않는다 (규칙이 있는 것 전부)', () => {
    const keys = new Set(userRules.flatMap((r) => r.target.items ?? []));
    expect(keys.size).toBeGreaterThan(10);
    for (const u of catalog.data.uniques!.filter((x) => keys.has(x.key)))
      for (const g of appraiseScreen(catalog, { query: u.name.ko, rules: userRules, notes: notes as unknown as TypeNote[], mode: 'ko' }).groups.filter((x) => x.key.endsWith(u.key)))
        for (const x of g.items) {
          const at = x.card!.blocks.findIndex((b) => b.kind === 'choice' || (b.kind === 'line' && (b.line.tone === 'preferred' || b.line.text === '필수')));
          const option = x.card!.blocks.findIndex((b) => b.kind === 'line' && b.line.tone === 'required');
          if (at >= 0) expect(at, x.title).toBeGreaterThan(option);
        }
  });

  it('세트 보너스: 이 아이템 → 세트 전체를 작은 글자 한 묶음으로', () => {
    const flows = (c: Card) => laid(c).flatMap((b) => (b.kind === 'flow' ? [b.items.map((x) => x.text).join(b.sep ?? ', ')] : []));
    const wing = cardOf('트랑', "base:ne9:set:Trang-Oul's Wing");
    expect(lines(wing, 'text')).toEqual(['세트 보너스 (이 아이템)', '세트 보너스 (전체)']);
    expect(flows(wing).slice(0, 3)).toEqual(['3개: 적의 독 저항 -25% · 4개: 생명력 회복 +15', '2개: 화염구 18, 마나 재생 15%', '3개: 화염벽 13, 마나 재생 15%']);
    expect(wing.blocks.filter((b) => b.kind !== 'notes').at(-1)!.kind).toBe('small');
    expect(wing.blocks.filter((b) => b.kind === 'small')).toHaveLength(1);
    expect(flows(wing).at(-1)).toMatch(/^전부: 강령술사 기술 3, /);
    // 정해진 아이템과 함께 착용해야 붙는 보너스 / 마지막 개수 보너스 = 전부 착용이면 한 줄로
    expect(flows(cardOf('시버브', "base:lrg:set:Civerb's Ward"))[0]).toMatch(/^시버브의 우상 함께: 마나 \+21~22 · 시버브의 곤봉 함께: /);
    expect(flows(cardOf('기욤의 얼굴', "base:xhm:set:Guillaume's Face")).filter((x) => x.startsWith('전부'))).toHaveLength(1);
  });


  it('규칙이 없는 세트: 안내 문장 없이 게임 툴팁처럼 옵션만', () => {
    const g = appraiseScreen(catalog, { query: '나즈의 수수께끼', rules: userRules, notes: [], mode: 'ko' }).groups.find((x) => x.kind === 'item')!;
    expect(lines(g.empty!.card!, 'hint')).toEqual(['엘더 스태프']);
    expect(lines(g.empty!.card!, 'text')).toEqual(['세트 보너스 (전체)']);
    expect(lines(g.empty!.card!, 'required')).toContain('모든 기술 1');
  });

  it('규칙도 고정 옵션도 없으면 이름과 "기준 없음" 만', () => {
    const g = first('매직 신발');
    expect(g.empty).toMatchObject({ title: '매직 신발', mark: '기준 없음' });
    expect(laid(g.empty!.card!).map((b) => b.kind === 'line' && b.line.text)).toEqual(['매직 신발', '기준 없음']);
  });

  it('모든 결과에 카드가 있다', () => {
    for (const q of ['수수께끼', '베르', '블러드 벨트', '냉파참', '레어 모너크', '매직 모너크', '유니크 참', '트랑', '상급 갑옷'])
      for (const g of appraiseScreen(catalog, { query: q, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups)
        for (const c of [...g.items.map((x) => x.card), ...(g.empty ? [g.empty.card] : [])]) expect(c && laid(c).length, `${q} ${g.key}`).toBeGreaterThan(1);
  });

  it('이름 있는 용도가 없으면 비교표에 이름 칸을 두지 않는다', () => {
    const g = group('매직 방패', 'type:ashd:magic');
    expect(table(g.compare!.card).rows[0]!.map((x) => x.text)).toEqual(['쌍패 *']);
  });

  it('용도를 안 적은 줄은 이름 칸을 비우고, * 는 마지막 조건 뒤에', () => {
    const rowsOf = (query: string, key: string) => table(group(query, key).compare!.card).rows.map((r) => r.map((x) => x.text));
    const circlet = rowsOf('매직 써클릿', 'type:circ:magic');
    expect(circlet.flat().filter((x) => x.startsWith('–'))).toEqual([]);
    expect(circlet).toContainEqual(['', '', '3 *']);
    expect(rowsOf('매직 방패', 'type:grim:magic')).toContainEqual(['악마 악술', '악마 3', '악마 속박 3']);
  });

  it('조건 하나만 다른 규칙은 한 묶음 (매직 셉터: 전투 기술 3 또는 팔라딘 기술 2)', () => {
    const g = group('매직 셉터', 'type:scep:magic');
    expect(g.items.map((x) => x.title)).toEqual(['피스트딘', '해머딘']);
    expect(slotRow(g.items[1]!.card!, '접두 1개')).toEqual(['전투 3 [장미 낙인의]', '성기사 2 [사제의]']);
    expect(useTexts(g.items[1]!.card!).map((x) => x[0])).toEqual(['해머딘 극딜']);
    const rows = compareRows(g.compare!.card);
    expect(rows.filter((r) => r[0])).toEqual([
      ['전투 3   성기사 2'], ['천상의 주먹 3', '피스트딘'], ['축복받은 망치 3   집중', '해머딘'],
      ['성기사 2'], ['축복받은 망치 3   집중 3', '해머딘 극딜'],
    ]);
    // 한손 근접 무기 공통 규칙(공속 40)은 셉터 제외 (사용자 2026-12-24)
    expect(rows.flat().some((x) => x.includes('공속 40'))).toBe(false);
    expect(rows.filter((r) => r[0] === '전투 3   성기사 2')).toHaveLength(1);
  });

  it('핵심이 옵션 하나뿐인 부적은 합치지 않는다', () => {
    expect(group('매직 큰 부적', 'type:mcha:magic')?.items.map((x) => x.title) ?? []).not.toContainEqual(expect.stringContaining('또는'));
  });
});

describe('룬워드 카드', () => {
  const card = (q: string) => appraiseScreen(catalog, { query: q, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.find((g) => g.kind === 'runewords')!.items[0]!.card!;
  it('소집: 뼈대는 베이스 한 번 + 필수만 (선호·메모 없음)', () => {
    const c = card('소집');
    expect(flow(c).filter((x) => x === '워 셉터')).toHaveLength(1);
    expect(lines(c, 'required')).toContainEqual(expect.stringMatching(/^노멀 원기 3↑ \+ 노솟 또는 5소켓/));
    expect(flow(c).filter((x) => x === '속죄 (3)')).toEqual([]);
    expect(memo(c)).toEqual([]);
    expect(c.blocks.length).toBeLessThan(30);
  });
  it('슬픔: 등급까지 통틀어 조건이 같은 베이스끼리 묶는다', () => {
    const c = card('슬픔');
    const at = c.blocks.findIndex((b) => b.kind === 'line' && b.line.text === '뼈대');
    expect(c.blocks.slice(at + 1).map((b) => (b.kind === 'flow' ? b.items.map((x) => x.text) : b.kind === 'line' && b.line.text))).toEqual([
      ['버서커 액스', '페이즈 블레이드', '즈바이핸더', '콜로서스 블레이드'],
      '노멀 5소켓',
      '상급 증뎀 15 + 5소켓',
      ['워 스파이크', '콜로서스 소드', '에틴 액스'],
      '노멀 5소켓 (고뇌)',
      '상급 증뎀 15 + 5소켓 (고뇌)',
    ]);
  });
  it('기억: 후보만 있으면 다음 중 하나', () => {
    const choice = card('기억').blocks.find((b) => b.kind === 'choice');
    expect(choice?.kind === 'choice' && choice.items.map((x) => x.text)).toEqual(['얼어붙은 갑옷', '오한 갑옷', '냉기 갑옷', '뇌우']);
  });
  it('혼돈: 추가 패치·옵션 제목 없이 간격, 뼈대에 메모 없음', () => {
    const c = card('혼돈');
    expect(lines(c, 'hint')).toEqual([]);
    expect(lines(c, 'text')).not.toContain('옵션');
    expect(c.blocks.some((b) => b.kind === 'gap')).toBe(true);
  });
});

describe('기본 방어력', () => {
  const groups = (query: string, mode: DisplayMode = 'ko') => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode }).groups.filter((g) => g.kind === 'item');
  /** 방어력 조각: 세트·유니크는 정보 줄의 가운데, 베이스는 한 줄 전체 */
  const defense = (c: Card) =>
    laid(c).flatMap((b) => (b.kind === 'line' ? (b.line.spans ?? [b.line]).map((x) => x.text.replace(/^ · /, '')) : [])).filter((x) => /^((에테 )?(베이스 방어력|방어)|Defense:) [\d~]+( ·.*| \(.*\))?$/.test(x));
  const card = (query: string, key: string, mode: DisplayMode = 'ko') => {
    const g = groups(query, mode).find((x) => x.key === key)!;
    return g.items[0]?.card ?? g.empty!.card!;
  };

  it('세트·유니크: 그 아이템의 표시 방어력을 베이스·레벨과 한 줄에', () => {
    const c = card('샤코', 'base:uap:unique:Harlequin Crest');
    expect(laid(c).slice(1, 3).map((b) => b.kind === 'line' && b.line.text)).toEqual(['할리퀸 관모 Lv62', '샤코 · 방어 98~141']);
    expect(defense(card('트랑', "base:utc:set:Trang-Oul's Girth"))).toEqual(['방어 134~166 (166↑)']);
  });

  it('노멀·익셉셔널 세트·유니크·레어는 업글마다 한 줄, 에테가 될 수 없으면 에테 값 없음', () => {
    const rows = (c: Card) => lines(c, 'hint').filter((x) => /^(베이스 방어력|방어|업글) /.test(x));
    // 규칙이 에테를 요구해도 보통 방어력이 함께 보인다
    const herald = card('자카룸의 전령', 'base:pa9:unique:Herald of Zakarum');
    expect(rows(herald)).toEqual(['방어 422~507 · 에테 (필수) 632~759', '업글 자카룸 쉴드 422~579 · 에테 632~867 (867↑)']);
    expect(herald.blocks.some((b) => b.kind === 'image' && !!b.ethereal)).toBe(false);
    expect(rows(card('트랑', "base:xul:set:Trang-Oul's Scales"))).toEqual(['방어 857', '업글 쉐도우 플레이트 1115~1392']);
    expect(rows(card('레어 헤비 벨트', 'base:tbl:rare'))[0]).toMatch(/^베이스 방어력 [\d~]+ · 에테 [\d~]+$/);
    expect(rows(card('매직 헤비 벨트', 'base:tbl:magic'))).toEqual([]);
    expect(rows(card('샤코', 'base:uap:unique:Harlequin Crest'))).toEqual([]);
  });

  it('베이스: 옵션이 붙기 전 값이라 베이스 방어력으로, 전체 비교와 기준 없음 카드에도', () => {
    expect(defense(card('매직 모너크', 'base:uit:magic'))).toEqual(['베이스 방어력 133~148']);
    expect(defense(groups('노멀 모너크')[0]!.compare!.card)).toEqual(['베이스 방어력 133~148']);
    const belt = groups('매직 헤비 벨트').find((g) => g.key === 'base:tbl:magic')!;
    expect(belt.empty!.mark).toBe('기준 없음');
    expect(defense(belt.empty!.card!)).toEqual(['베이스 방어력 6']);
  });

  it('룬워드 + 베이스: 완성했을 때의 방어력 (룬워드 카드는 표, 베이스 카드는 한 줄)', () => {
    const rw = (q: string) => group(q, 'runewords').items[0]!.card!;
    for (const q of ['수수 아칸', '아칸 수수께끼'])
      expect([table(rw(q)).head, ...table(rw(q)).rows.map((r) => r.map((x) => x.text))], q).toEqual([
        ['완성 방어력', '보통', '에테'],
        ['아콘 플레이트', '1160~1299', '1365~1561'],
        ['상급 방상 15%', '1353~1378', '1655~1680'],
      ]);
    expect(lines(card('수수 아칸', 'base:utp:normal'), 'hint')).toEqual(['수수께끼 방어 1160~1299']);
    expect(lines(card('수수 아칸', 'base:utp:superior'), 'hint')).toEqual(['수수께끼 방어 1353~1378']);
    expect(lines(card('에테 인내 세크', 'base:uar:normal'), 'hint')).toEqual(['인내 에테 방어 2205~2715']);
    // 베이스를 정하지 않았거나 무기면 없다
    expect(group('수수께끼', 'runewords').items[0]!.card?.blocks.some((b) => b.kind === 'table') ?? false).toBe(false);
    expect(groups('콜블 죽숨').flatMap((g) => g.items.flatMap((x) => x.card?.blocks ?? [])).some((b) => b.kind === 'table')).toBe(false);
  });

  it('그림이 에테면 값도 에테', () => {
    expect(defense(card('에테 샤코', 'base:uap:unique:Harlequin Crest'))).toEqual(['에테 방어 147~211']);
    expect(defense(card('에테 매직 모너크', 'base:uit:magic'))).toEqual(['에테 베이스 방어력 199~222']);
    for (const q of ['모너크', '에테 모너크', '유니크 방패', '에테 폭풍막이', '트랑', '레어 샤코'])
      for (const g of groups(q))
        for (const x of g.items)
          for (const line of defense(x.card!)) expect(line.includes('에테'), `${q} ${x.title}`).toBe(x.card!.blocks.some((b) => b.kind === 'image' && !!b.ethereal));
  });

  it('방어구가 아니거나 종류로만 찾았으면 없다', () => {
    for (const q of ['매직 클러', '콜블', '마라', '레어 반지', '작은 부적', '매직 신발'])
      for (const g of groups(q)) for (const c of [g.compare?.card, g.empty?.card, ...g.items.map((x) => x.card)]) if (c) expect(defense(c), `${q} ${g.key}`).toEqual([]);
  });

  it('영어는 공식 문구', () => {
    expect(defense(card('샤코', 'base:uap:unique:Harlequin Crest', 'en'))).toEqual(['Defense: 98~141']);
    expect(defense(card('에테 매직 모너크', 'base:uit:magic', 'en'))).toEqual(['Defense: 199~222 (Ethereal)']);
  });
});

it('유니크의 네 저항이 같은 수치면 비교표에도 올레 하나로 (뼈불길)', () => {
  const rows = table(group('유니크 부두 머리', 'type:head:unique').compare!.card).rows.map((r) => r.map((c) => c.text));
  expect(rows).toContainEqual(['뼈불길', '강령술사 3↑', '올레 30↑']);
});
