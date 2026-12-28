import { bundledCatalog } from '../bundled';
import { describe, expect, it } from 'vitest';
import { matchesQuery } from '../i18n/search';
import { storedRules, userRules } from '../rules/load-rules.test-helper';
import { TERMS } from '../rules/terms';
import { appraise } from './appraise';
import { parseKeywords, quickAppraise } from './quick';
import { searchItems } from './type-labels';

const catalog = bundledCatalog();

describe('parseKeywords', () => {
  it('splits quality / ethereal words, spaced or attached', () => {
    expect(parseKeywords('매직 모너크')).toEqual({ quality: 'magic', ethereal: false, text: '모너크' });
    expect(parseKeywords('매직모너크')).toEqual({ quality: 'magic', ethereal: false, text: '모너크' });
    expect(parseKeywords('노멀 에테 콜로서스 블레이드')).toEqual({ quality: 'normal', ethereal: true, text: '콜로서스 블레이드' });
    expect(parseKeywords('에테콜로서스 블레이드')).toEqual({ ethereal: true, text: '콜로서스 블레이드' });
    expect(parseKeywords('rare ring')).toEqual({ quality: 'rare', ethereal: false, text: 'ring' });
    expect(parseKeywords('크랩 목걸이')).toEqual({ quality: 'crafted', ethereal: false, text: '목걸이' });
    expect(parseKeywords('크랩목걸이')).toEqual({ quality: 'crafted', ethereal: false, text: '목걸이' });
    expect(parseKeywords('세트')).toEqual({ quality: 'set', ethereal: false, text: '' });
  });
});

describe('quickAppraise', () => {
  it('매직 모너크 → only monarch, magic, with valuable rules', () => {
    const r = quickAppraise(catalog, userRules, '매직 모너크');
    expect(r.items.map((i) => i.code)).toEqual(['uit']);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]!.quality).toBe('magic');
    expect(r.groups[0]!.hits.length).toBeGreaterThan(0);
  });
  it('모너크 without quality → every quality that has hits (normal 4os etc.)', () => {
    const qs = quickAppraise(catalog, userRules, '모너크').groups.map((g) => g.quality);
    expect(qs).toContain('normal');
    expect(qs).toContain('magic');
  });
  it('ethereal is just another condition: shown without typing 에테', () => {
    const plain = quickAppraise(catalog, userRules, '노멀 콜로서스 블레이드').groups[0]!.hits.map((h) => h.rule.id);
    const eth = quickAppraise(catalog, userRules, '노멀 에테 콜로서스 블레이드').groups[0]!.hits.map((h) => h.rule.id);
    expect(plain).toContain('normal-colossus-blade-5os-eth');
    expect(eth).toContain('normal-colossus-blade-5os-eth');
    expect(quickAppraise(catalog, userRules, '매직 뚜껑').groups[0]!.hits.map((h) => h.rule.id)).toContain('magic-helm-max-def-eth');
  });
  it('explicit quality with nothing useful still returns an empty group', () => {
    const r = quickAppraise(catalog, userRules, '레어 모너크');
    expect(r.groups).toHaveLength(1);
  });
  it('반지 → one item (type wins over same-named base)', () => {
    expect(quickAppraise(catalog, userRules, '레어 반지').items).toHaveLength(1);
  });
});

describe('groupHits', () => {
  it('레어 반지 → a few families (core + variants)', async () => {
    const { groupHits } = await import('./quick');
    const g = quickAppraise(catalog, userRules, '레어 반지').groups[0]!;
    const fams = groupHits(g.hits);
    expect(fams.length).toBeLessThan(10);
    expect(fams.reduce((n, f) => n + 1 + f.variants.length, 0)).toBe(g.hits.length);
    const ml = fams.find((f) => f.root?.rule.use === '패캐마흡링')!;
    expect(ml.root!.rule.wanted.map((w) => w.stat)).toEqual(['item_fastercastrate', 'manadrainmindam']);
    expect(ml.variants.length).toBe(g.hits.filter((h) => h.rule.use === '패캐마흡링').length - 1);
  });
});

describe('groupHits clusters standalone rules', () => {
  it('매직 모너크 → one row: 4소켓 + one of several', async () => {
    const { groupHits } = await import('./quick');
    const g = quickAppraise(catalog, userRules, '매직 모너크').groups[0]!;
    const fams = groupHits(g.hits);
    expect(fams).toHaveLength(1);
    expect(fams[0]!.root).toBeUndefined();
    expect(fams[0]!.variants).toHaveLength(g.hits.length);
  });
});

describe('에테 콜블 / colored / superior best', () => {
  it('specific rule hides a same-condition general one', () => {
    const normal = quickAppraise(catalog, userRules, '노멀 에테 콜블').groups.find((g) => g.quality === 'normal')!;
    const eth6 = normal.hits.filter((h) => h.rule.sockets?.min === 6 && h.rule.target.ethereal);
    expect(eth6.map((h) => h.rule.use)).toEqual(['죽숨']);
  });
});

describe('극딮 뚜껑 (defense 711+ = 에테 + 방상 200 의 최종 방어)', () => {
  const has = (q: string) => quickAppraise(catalog, userRules, q).groups.flatMap((g) => g.hits).find((h) => h.rule.id === 'magic-helm-max-def-eth');
  it('only 코로나 · 스파이어드 헬름 · 본 비지즈', () => {
    expect(has('매직 코로나')?.check.defenseMax).toBe(747);
    expect(has('매직 스파이어드 헬름')?.check.defenseMax).toBe(720);
    expect(has('매직 본 비지즈')?.check.defenseMax).toBe(711);
    expect(has('매직 데몬헤드')).toBeUndefined();
    expect(has('매직 샤코')).toBeUndefined();
  });
  it('type search: best of target bases, excluded types (바바·드루 투구) ignored', () => {
    expect(has('매직 뚜껑')?.check.defenseMax).toBe(747);
  });
});

describe('item slang search', () => {
  it('콜블·페블·아칸·세크갑·뚜껑', () => {
    const first = (q: string) => quickAppraise(catalog, userRules, q).items.map((i) => i.label.ko);
    expect(first('레어 콜블')).toEqual(['콜로서스 블레이드']);
    expect(first('페블')).toEqual(['페이즈 블레이드']);
    expect(first('매직 아칸')).toEqual(['아콘 플레이트']);
    expect(first('세크갑')).toEqual(['세이크리드 아머']);
    expect(first('석궁')).toEqual(['쇠뇌']);
    expect(first('와플')).toEqual(['와이어 플리스']);
    expect(first('뚜껑')).toEqual(['투구', '바바리안 투구', '드루이드 투구', '써클릿']);
    // 약어 종류 + 그 종류 안에서 이름이 맞는 베이스 (2026-12-17)
    expect(first('헬멧')).toEqual(['투구', '바바리안 투구', '드루이드 투구', '써클릿', '어썰트 헬멧', '세비지 헬멧']);
    expect(first('매직 드루 뚜껑')).toEqual(['드루이드 투구']);
    expect(first('바바뚜껑')).toEqual(['바바리안 투구']);
    expect(first('레어 다뎀')).toEqual(['다이어뎀']);
  });
});

describe('약어 하나가 세트·유니크와 베이스·종류를 함께 가리킬 때', () => {
  const names = (q: string) => quickAppraise(catalog, userRules, q).groups.map((g) => `${g.item.label.ko}/${g.quality}/${g.hits.length}`);
  /** 테스트 안에서만 유니크 약어를 등록한다 (실제 등록은 사용자가 정한다) */
  const withAlias = (key: string, alias: string, run: () => void) => {
    const before = TERMS.uniques[key];
    TERMS.uniques[key] = [...(before ?? []), alias];
    try {
      run();
    } finally {
      if (before) TERMS.uniques[key] = before;
      else delete TERMS.uniques[key];
    }
  };

  it('등록한 유니크 약어가 종류 이름과 같아도: 유니크 먼저, 종류 결과는 그대로 뒤에', () => {
    const before = names('투구').filter((n) => !n.includes('/unique/')); // 유니크에 보인 규칙은 종류 결과에서 빠진다
    expect(before.length).toBeGreaterThan(0);
    withAlias('Harlequin Crest', '투구', () => expect(names('투구')).toEqual([expect.stringMatching(/^할리퀸 관모\/unique\//), ...before]));
  });
  it('세트 부위도 같다 (세트에 보인 규칙은 빼고)', () => {
    const base = names('윙드 헬름').filter((n) => !n.includes('/set/'));
    expect(base.length).toBeGreaterThan(0);
    withAlias("Guillaume's Face", '윙드 헬름', () => expect(names('윙드 헬름')).toEqual([expect.stringMatching(/^기욤의 얼굴\/set\//), ...base]));
  });
});

describe('베이스 이름·약어로 그 베이스의 유니크 찾기', () => {
  const groups = (q: string) => quickAppraise(catalog, userRules, q).groups;
  const names = (q: string) => groups(q).map((g) => `${g.item.label.ko}/${g.quality}`);
  const uniques = (q: string) => groups(q).filter((g) => g.unique).map((g) => g.item.label.ko);

  it.each([
    ['샤코', '할리퀸 관모', ['샤코/rare']],
    ['다뎀', '그리폰의 눈', ['다이어뎀/magic', '다이어뎀/rare']],
  ])('%s: 유니크 먼저 + 베이스 결과, 유닉·유니크를 붙이면 유니크만', (alias, unique, base) => {
    expect(names(alias)).toEqual([`${unique}/unique`, ...base]);
    for (const q of [`유닉 ${alias}`, `유니크 ${alias}`, `유닉${alias}`, `유니크${alias}`]) expect(names(q), q).toEqual([`${unique}/unique`]);
  });
  it('유니크가 여럿인 베이스는 모두', () => {
    for (const q of ['페이즈 블레이드', '유닉 페이즈 블레이드']) expect(uniques(q).sort(), q).toEqual(['라이트세이버', '푸른 서슬']);
    expect(uniques('세크갑')).toHaveLength(2);
  });
  it('유니크가 없는 베이스는 전과 같다', () => {
    expect(names('크리스탈 소드')).toEqual(['크리스탈 소드/magic', '크리스탈 소드/normal']);
    expect(names('유닉 크리스탈 소드')).toEqual(['크리스탈 소드/unique']);
    expect(groups('유닉 크리스탈 소드')[0]!.hits).toEqual([]);
  });
  it('다른 등급을 쓰면 유니크는 안 나온다', () => {
    expect(names('매직 샤코')).toEqual(['샤코/magic']);
    expect(names('레어 샤코')).toEqual(['샤코/rare']);
    expect(uniques('세트 샤코')).toEqual([]);
  });
  it('모든 베이스: 이름으로 찾으면 그 베이스의 유니크가 빠짐없이 (종류 이름과 같은 베이스 제외)', () => {
    const all = (catalog.data.uniques ?? []).filter((u) => u.kind === 'unique' && u.spawnable);
    for (const b of catalog.data.bases.filter((x) => x.spawnable && !x.quest)) {
      const r = quickAppraise(catalog, [], b.name.ko);
      if (r.items.some((i) => i.kind === 'type')) continue;
      const found = new Set(r.groups.flatMap((g) => (g.unique ? [g.unique.key] : [])));
      for (const u of all.filter((x) => x.baseCode === b.code)) expect(found.has(u.key), `${b.name.ko} → ${u.name.ko}`).toBe(true);
    }
  });
  it('모든 베이스: 유니크를 붙이면 그 베이스의 유니크만 (다른 베이스의 유니크를 노린 규칙도 빼고)', () => {
    const own = new Set((catalog.data.uniques ?? []).filter((u) => u.kind === 'unique' && u.spawnable).map((u) => u.baseCode));
    const wrong: string[] = [];
    for (const b of catalog.data.bases.filter((x) => x.spawnable && !x.quest && own.has(x.code))) {
      const r = quickAppraise(catalog, userRules, `유니크 ${b.name.ko}`);
      if (r.items.some((i) => i.kind === 'type')) continue;
      if (!r.groups.length || r.groups.some((g) => !g.unique)) wrong.push(b.name.ko);
    }
    expect(wrong).toEqual([]);
    expect(names('유닉 툼 원드')).toEqual(['레오릭 왕의 팔/unique']);
    expect(names('툼 원드')).toContain('툼 원드/unique');
  });
  it('유니크에 보인 규칙은 베이스에서 되풀이하지 않는다', () => {
    expect(names('유니크 라이트 건틀릿')).toEqual(['마수/unique']);
    expect(names('라이트 건틀릿').filter((n) => n.endsWith('/unique'))).toEqual(['마수/unique']);
    expect(groups('라이트 건틀릿')[0]!.hits).toHaveLength(1);
  });
  it('종류 이름·베이스 코드·일부만 맞은 베이스로는 넓히지 않는다', () => {
    for (const q of ['반지', '목걸이', '유니크 반지', '유니크 장갑', 'amu', 'rin', '메쉬', '그림']) expect(uniques(q), q).toEqual([]);
  });
  it('유닉 + 유니크 이름, 이름·베이스의 일부', () => {
    expect(names('유닉 할리퀸 관모')).toEqual(['할리퀸 관모/unique']);
    expect(names('유닉 할리퀸')).toEqual(['할리퀸 관모/unique']);
    expect(names('유닉 메피장')).toEqual(['마수/unique']);
    expect(names('유닉 그리폰')).toEqual(['그리폰의 눈/unique']);
    expect(uniques('유닉 메쉬').sort()).toEqual(['거미 그물띠', '비단매듭', '어스름의 덫', '장대막이']); // 거미 그물띠 = 약어 '아라크니드 메쉬'
  });
});

describe('영문 약어가 엉뚱한 베이스에 걸리지 않는다', () => {
  const codes = (q: string) => searchItems(catalog, q).map((i) => i.code);
  it('mf (코드 amf) · cta (Runic Talons) → 없음', () => {
    for (const q of ['mf', 'cta', 'MF', 'CTA']) {
      expect(codes(q), q).toEqual([]);
      expect(quickAppraise(catalog, userRules, q).groups, q).toEqual([]);
    }
  });
  it('베이스 코드 전체·영문 이름·이름 일부는 그대로', () => {
    expect(codes('amf')).toEqual(['amf']);
    expect(codes('7tw')).toEqual(['7tw']);
    for (const q of ['runic talons', 'RunicTalons', 'runicta', 'talons']) expect(codes(q), q).toContain('7tw');
  });
  it('영문 이름은 낱말 안이나 낱말 첫머리부터만', () => {
    const name = { ko: '', en: 'Runic Talons' };
    expect(['unic', 'runicta', 'alon', 'runic talons'].every((q) => matchesQuery(name, q))).toBe(true);
    expect(matchesQuery(name, 'cta')).toBe(false);
  });
});

describe('runewords', () => {
  it('죽숨·고뇌·명굴 search', async () => {
    const { searchRunewords } = await import('./runewords');
    const [rw] = searchRunewords(catalog, '죽숨');
    expect(rw?.name.ko).toBe('죽어가는 자의 숨결');
    expect(searchRunewords(catalog, '고뇌')[0]?.name.ko).toBe('슬픔');
    expect(searchRunewords(catalog, '명굴')[0]?.name.ko).toBe('명예의 굴레');
    expect(searchRunewords(catalog, '반지')).toEqual([]);
  });
});

describe('set / unique name search', () => {
  it('이름·은어로 세트·유니크 아이템 찾기', () => {
    const names = (q: string) => quickAppraise(catalog, userRules, q).groups.map((g) => `${g.item.label.ko}/${g.quality}`);
    expect(names('마수')).toEqual(['마수/unique']);
    expect(names('메피장')).toEqual(['마수/unique']);
    expect(names('트랑장')).toEqual(['트래그울의 발톱/set']);
    expect([names('데스웹'), names('호우먼'), names('호문클루스'), names('다크포스')]).toEqual([['죽음의 거미줄/unique'], ['호문쿨루스/unique'], ['호문쿨루스/unique'], ['어둠의 종자/unique']]);
    expect(names('트랑')).toHaveLength(5);
    const claws = quickAppraise(catalog, userRules, '트랑장').groups[0]!;
    expect(claws.hits).toHaveLength(1);
    expect(claws.unique).toBeDefined();
    expect(names('유니크 장갑')).toEqual(['장갑/unique']);
  });
  it('세트 이름 + 부위 → 그 세트의 그 부위만', () => {
    const names = (q: string) => quickAppraise(catalog, userRules, q).groups.map((g) => `${g.item.label.ko}/${g.quality}/${g.hits.length}`);
    for (const q of ['트랑방패', '트랑 방패', '트랑울 방패', '트래그울 방패', '세트 트랑방패']) expect(names(q), q).toEqual(['트래그울의 날개/set/1']);
    for (const q of ['트랑장갑', '트랑울 장갑']) expect(names(q), q).toEqual(['트래그울의 발톱/set/1']);
    expect(names('트랑 벨트')).toEqual(['트래그울의 끈/set/1']);
    for (const q of ['트랑', '트랑 세트', '트래그울 셋트']) expect(names(q), q).toHaveLength(5);
    expect(names('트랑 반지')).toEqual([]);
    expect(names('유니크 트랑방패')).toEqual([]);
  });
});

describe('registered set/unique rules show up', () => {
  it('세트 벨트 (트랑 벨트 업그레이드 방어) / 유니크 부츠 (골수걸음)', () => {
    expect(quickAppraise(catalog, userRules, '세트 벨트').groups[0]!.hits).toHaveLength(1);
    // 베이스 '부츠' 의 유니크(다혈질)가 먼저, 신발 종류 묶음은 그 뒤
    expect(quickAppraise(catalog, userRules, '유니크 부츠').groups.find((g) => g.item.code === 'boot')!.hits).toHaveLength(1);
    expect(quickAppraise(catalog, userRules, '골수걸음').groups[0]!.hits).toHaveLength(1);
    expect(quickAppraise(catalog, userRules, '마수').groups[0]!.hits.map((h) => h.rule.defense)).toEqual([{ min: 98, upgraded: true }]);
  });
});

describe('set/unique ordering and notes', () => {
  it('그리스: registered item first; no base-type notes on set items', async () => {
    const { notesFor } = await import('../rules/notes');
    const groups = quickAppraise(catalog, userRules, '그리스').groups;
    expect(groups[0]!.item.label.ko).toBe('그리스월드의 명예');
    const note = { id: 'n', target: { types: ['ashd'] }, note: '베이스 고르는 법' };
    expect(notesFor([note], ['ashd', 'shld'], 'set')).toEqual([]);
    expect(notesFor([note], ['ashd', 'shld'], 'magic')).toHaveLength(1);
  });
});

describe('normal paladin scepter (war/divine scepter, caduceus · no socket or 4~5)', () => {
  it('FoH 2+ and hammer 2+ conc 1+ cores on war scepter, none on grand scepter', () => {
    const ids = quickAppraise(catalog, userRules, '노말 워 셉터').groups[0]!.hits.map((h) => h.rule.id);
    expect(ids).toContain('normal-scepter-foh~1.1');
    expect(ids).toContain('normal-scepter-hammer-conc~3.3');
    const gsc = quickAppraise(catalog, userRules, '노말 그랜드 셉터').groups.flatMap((g) => g.hits.map((x) => x.rule.id));
    expect(gsc.filter((id) => id.startsWith('normal-scepter-foh'))).toEqual([]);
  });
  it('3원기 5솟 (소집 재료) 는 5솟 가능한 셉터 3종에만', () => {
    const ids = (q: string) => quickAppraise(catalog, userRules, q).groups.flatMap((g) => g.hits.map((h) => h.rule.id));
    for (const q of ['노말 워 셉터', '노말 디바인 셉터', '노말 카두세우스']) expect(ids(q), q).toContain('normal-scepter-vigor-cta');
    expect(ids('노말 그랜드 셉터')).not.toContain('normal-scepter-vigor-cta');
  });
});

describe('hidden rules', () => {
  const hidden = storedRules.filter((r) => r.hidden);
  it('저장만 하고 감정 결과에는 없음 (원래 있던 규칙은 그대로)', () => {
    expect(hidden.map((r) => r.id).sort()).toEqual(['magic-belt-ed200-life100', 'magic-boots-frw40-mana40', 'magic-gloves-ed200', 'magic-spear-eth-ed300-repair']);
    for (const q of ['매직 신발', '매직 벨트']) expect(quickAppraise(catalog, storedRules, q).groups[0], q).toMatchObject({ hits: [], ruleCount: 0 });
    // 창은 하위 종류(아마존 투창)의 규칙만 나온다
    expect(quickAppraise(catalog, storedRules, '매직 창').groups.map((g) => [g.item.code, g.hits.map((h) => h.rule.id)])).toEqual([['ajav', ['magic-amazon-javelin-6jav-ias40']]]);
    expect(quickAppraise(catalog, storedRules, '매직 자벨린').groups.map((g) => [g.item.code, g.hits.map((h) => h.rule.id)])).toEqual([['ajav', ['magic-amazon-javelin-6jav-ias40']]]);
    expect(quickAppraise(catalog, storedRules, '매직 장갑').groups[0]!.hits.map((h) => h.rule.id)).toEqual(['magic-gloves-3jav-ias20']);
  });
  it('숨긴 규칙도 실제로 나올 수 있는 조합', () => {
    for (const { hidden: _, ...r } of hidden) {
      const hits = appraise(catalog, [r], { typeCode: r.target.types![0]!, quality: 'magic' }).rules;
      expect(hits.length, r.id).toBeGreaterThan(0);
      for (const h of hits) expect(h.check.ok, h.rule.id).toBe(true);
    }
  });
});

describe('약어를 등록해도 기존 결과가 사라지지 않는다 (2026-12-17)', () => {
  const groups = (q: string) => quickAppraise(catalog, userRules, q).groups;
  const labels = (q: string) => [...new Set(groups(q).map((g) => (g.unique ? `U:${g.unique.name.ko}` : `${g.item.kind}:${g.item.label.ko}`)))];
  it.each([
    ['액스', ['U:죽음의 날', 'type:도끼']],
    ['헬름', ['U:영예의 두건모', 'type:투구', 'type:바바리안 투구', 'type:드루이드 투구', 'type:써클릿']],
    ['크로스보우', ['U:신혈쐐기', 'type:쇠뇌']],
    ['스피어', ['U:용창', 'type:창', 'type:아마존 창', 'type:아마존 투창']],
  ])('종류 약어와 이름이 같은 베이스: %s → 유니크, 종류 (같은 규칙을 베이스로 되풀이하지 않음)', (q, want) => {
    expect(labels(q)).toEqual(want);
  });
  it('벨트: 허리띠 묶음에 있는 규칙을 베이스 벨트로 한 번 더 보여 주지 않는다 (2026-12-24)', () => {
    for (const q of ['벨트', '레어 벨트', '매직 벨트', '세트 벨트']) {
      expect(labels(q), q).toContain('type:허리띠');
      expect(labels(q), q).not.toContain('base:벨트');
    }
    // 빠진 베이스 묶음의 규칙은 모두 종류 묶음에 있다
    expect(new Set(groups('벨트').flatMap((g) => g.hits.map((h) => h.rule.id)))).toEqual(new Set(groups('허리띠').flatMap((g) => g.hits.map((h) => h.rule.id))));
  });
  it('종류 약어 + 이름 일부가 맞는 베이스는 그대로 (소드 · 보우 · 아머 · 글러브 · 스태프)', () => {
    for (const [q, base] of [['소드', '크리스탈 소드'], ['보우', '롱보우'], ['아머', '퀼티드 아머'], ['글러브', '체인 글러브'], ['스태프', '배틀 스태프']] as const) {
      expect(labels(q)[0], q).toMatch(/^type:/);
      expect(labels(q), q).toContain(`base:${base}`);
    }
    expect(groups('소드').some((g) => g.hits.some((h) => h.rule.id === 'normal-crystal-sword-6os'))).toBe(true);
    expect(labels('유닉 소드')).toContain('U:그림자송곳니');
  });
  it('자벨: 투창 종류로 잡혀도 자벨마 장갑 규칙이 나온다', () => {
    expect(groups('자벨').some((g) => g.item.code === 'glov' && g.hits.some((h) => h.rule.use === '자벨마'))).toBe(true);
  });
  it('피 · 유닉 피: 창 약어(스피어)에 일부 맞아도 스피어 베이스와 용창', () => {
    expect(labels('피')).toContain('base:스피어');
    expect(labels('유닉 피')).toContain('U:용창');
  });
  it('번개: 룬워드 약어(신성한 번개)에 일부만 맞아도 오브·지팡이 규칙', () => {
    expect(labels('번개')).toEqual(['type:오브', 'type:지팡이']);
  });
  it('링 · 뚜껑은 그 종류(와 하위 종류)만', () => {
    expect(labels('링')).toEqual(['type:반지']);
    expect(labels('뚜껑')).toEqual(['type:투구', 'type:바바리안 투구', 'type:드루이드 투구', 'type:써클릿']);
  });
});
