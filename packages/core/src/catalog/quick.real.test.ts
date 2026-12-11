import affixes from '@jupjup/data/dist/3.4.95032/affixes.json';
import bases from '@jupjup/data/dist/3.4.95032/bases.json';
import itemTypes from '@jupjup/data/dist/3.4.95032/item-types.json';
import properties from '@jupjup/data/dist/3.4.95032/properties.json';
import propertyGroups from '@jupjup/data/dist/3.4.95032/property-groups.json';
import skillTabs from '@jupjup/data/dist/3.4.95032/skill-tabs.json';
import skills from '@jupjup/data/dist/3.4.95032/skills.json';
import stats from '@jupjup/data/dist/3.4.95032/stats.json';
import strings from '@jupjup/data/dist/3.4.95032/strings.json';
import uniques from '@jupjup/data/dist/3.4.95032/uniques.json';
import runewords from '@jupjup/data/dist/3.4.95032/runewords.json';
import { describe, expect, it } from 'vitest';
import { userRules } from '../rules/load-rules.test-helper';
import { createCatalog, type CatalogData } from './catalog';

const catalog = createCatalog({
  itemTypes, bases, affixes, properties, propertyGroups, stats, skills, skillTabs, strings, uniques, runewords,
} as unknown as CatalogData);
import { createFormatter } from '../format';
import { parseKeywords, quickAppraise } from './quick';

describe('parseKeywords', () => {
  it('splits quality / ethereal words, spaced or attached', () => {
    expect(parseKeywords('매직 모너크')).toEqual({ quality: 'magic', ethereal: false, text: '모너크' });
    expect(parseKeywords('매직모너크')).toEqual({ quality: 'magic', ethereal: false, text: '모너크' });
    expect(parseKeywords('노멀 에테 콜로서스 블레이드')).toEqual({ quality: 'normal', ethereal: true, text: '콜로서스 블레이드' });
    expect(parseKeywords('에테콜로서스 블레이드')).toEqual({ ethereal: true, text: '콜로서스 블레이드' });
    expect(parseKeywords('rare ring')).toEqual({ quality: 'rare', ethereal: false, text: 'ring' });
    expect(parseKeywords('세트')).toEqual({ quality: 'set', ethereal: false, text: '' });
  });
});

describe('quickAppraise', () => {
  const fmt = createFormatter(catalog);
  it('매직 모너크 → only monarch, magic, with valuable rules', () => {
    const r = quickAppraise(catalog, userRules, '매직 모너크');
    expect(r.items.map((i) => i.code)).toEqual(['uit']);
    expect(r.groups).toHaveLength(1);
    expect(r.groups[0]!.quality).toBe('magic');
    expect(r.groups[0]!.hits.length).toBeGreaterThan(0);
    const hit = r.groups[0]!.hits[0]!;
    expect(fmt.ruleHow(hit.check, 'ko')).not.toBe('');
  });
  it('모너크 without quality → every quality that has hits (normal 4os etc.)', () => {
    const qs = quickAppraise(catalog, userRules, '모너크').groups.map((g) => g.quality);
    expect(qs).toContain('normal');
    expect(qs).toContain('magic');
  });
  it('ethereal-only rules only when 에테 is typed', () => {
    const plain = quickAppraise(catalog, userRules, '노멀 콜로서스 블레이드').groups[0]!.hits.map((h) => h.rule.id);
    const eth = quickAppraise(catalog, userRules, '노멀 에테 콜로서스 블레이드').groups[0]!.hits.map((h) => h.rule.id);
    expect(plain).not.toContain('normal-colossus-blade-5os-eth');
    expect(eth).toContain('normal-colossus-blade-5os-eth');
  });
  it('explicit quality with nothing useful still returns an empty group', () => {
    const r = quickAppraise(catalog, userRules, '레어 모너크');
    expect(r.groups).toHaveLength(1);
  });
  it('반지 → one item (type wins over same-named base)', () => {
    expect(quickAppraise(catalog, userRules, '레어 반지').items).toHaveLength(1);
  });
  it('conditions filled by one affix are shown as one pair (막기의)', () => {
    const g = quickAppraise(catalog, userRules, '매직 모너크').groups[0]!;
    const h = g.hits.find((x) => x.rule.id === 'magic-shield-4os~1.1')!;
    const texts = fmt.ruleConditions(h.rule, 'ko', h.check).map((c) => c.text);
    expect(texts).toContain('쌍패');
    expect(fmt.ruleConditions(h.rule, 'ko', h.check).find((c) => c.text === '쌍패')?.full).toBe('막기 확률 증가 20 (으뜸) / 막기 속도 30 (으뜸)');
    expect(texts.length).toBe(h.rule.wanted.length);
  });
  it('short labels, element and full name', () => {
    const g = quickAppraise(catalog, userRules, '레어 반지').groups[0]!;
    const lines = g.hits.flatMap((h) => fmt.ruleConditions(h.rule, 'ko', h.check));
    const fire = lines.find((l) => l.full.startsWith('화염 저항 30'))!;
    expect(fire.text).toBe('파레 30');
    expect(fire.element).toBe('fire');
    expect(lines.find((l) => l.full.startsWith('공격 시 8% 확률 연쇄 번개'))?.text).toBe('체라 8%');
    expect(lines.find((l) => l.text.startsWith('피 '))?.element).toBe('life');
    expect(lines.find((l) => l.text.startsWith('마흡'))?.element).toBe('mana');
    const combat = lines.find((l) => l.text.startsWith('힘+민'))!;
    expect(combat.text).toBe('힘+민+피÷3+어레÷5 70+');
    expect(combat.full).toBe('힘·민첩 1당 1점, 생명력 3당 1점, 명중률 5당 1점 — 합계 70점 이상');
    const boots = quickAppraise(catalog, userRules, '레어 신발').groups[0]!.hits.flatMap((h) => fmt.ruleConditions(h.rule, 'ko', h.check));
    expect(boots.map((l) => l.text)).toContain('레지합 80+ (으뜸 120)');
    expect(boots.find((l) => l.text.startsWith('레지합('))?.text).toBe('레지합(라레·콜레·포레) 1+ (으뜸 120)');
  });
  it('ruleConditions lists sockets / ethereal', () => {
    const g = quickAppraise(catalog, userRules, '노멀 에테 콜로서스 블레이드').groups[0]!;
    const h = g.hits.find((x) => x.rule.id === 'normal-colossus-blade-5os-eth')!;
    expect(fmt.ruleConditions(h.rule, 'ko', h.check).map((c) => c.text)).toEqual(['에테', '5소켓']);
    expect(fmt.ruleConditions(h.rule, 'ko', h.check)[0]!.full).toBe('에테리얼');
  });
});

describe('condition wording', () => {
  it('리콰 is shown like the game text', () => {
    const fmt = createFormatter(catalog);
    expect(fmt.formatCondition({ stat: 'item_req_percent', max: -15 }, 'ko')).toBe('착용 조건 -15% 이하');
    expect(fmt.formatCondition({ stat: 'item_req_percent', max: -30, best: -30 }, 'ko')).toBe('착용 조건 -30% (으뜸)');
    expect(fmt.formatCondition({ stat: 'item_fastergethitrate', min: 17, best: 17 }, 'ko')).toBe('타격 회복 속도 17 (으뜸)');
    expect(fmt.formatCondition({ stat: 'item_skillonattack', param: 53, min: 1, chance: 8 }, 'ko')).toBe('공격 시 8% 확률 연쇄 번개');
    expect(fmt.formatCondition({ stat: 'item_skillonhit', param: 66, min: 1, best: 1 }, 'ko')).toBe('적중 시 피해 증폭');
    expect(fmt.formatCondition({ stat: 'item_skillongethit', param: 44, min: 5 }, 'ko')).toBe('피격 시 서릿발 레벨 5+');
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
  it('specific rule hides a same-condition general one; 으뜸 and colored wording', () => {
    const fmt = createFormatter(catalog);
    const normal = quickAppraise(catalog, userRules, '노멀 에테 콜블').groups.find((g) => g.quality === 'normal')!;
    const eth6 = normal.hits.filter((h) => h.rule.sockets?.min === 6 && h.rule.target.ethereal);
    expect(eth6.map((h) => h.rule.use)).toEqual(['죽숨']);
    const sup = quickAppraise(catalog, userRules, '상급 에테 콜블').groups.find((g) => g.quality === 'superior')!;
    expect(sup.hits.flatMap((h) => fmt.ruleConditions(h.rule, 'ko', h.check)).map((c) => c.text)).toContain('증뎀 15');
    expect(fmt.formatCondition({ stat: 'firemaxdam', min: 1, colored: true }, 'ko', true)).toBe('파뎀 (색 변경)');
  });
});

describe('item slang search', () => {
  it('콜블·페블·아칸·세크갑·뚜껑', () => {
    const first = (q: string) => quickAppraise(catalog, userRules, q).items.map((i) => i.label.ko);
    expect(first('레어 콜블')).toEqual(['콜로서스 블레이드']);
    expect(first('페블')).toEqual(['페이즈 블레이드']);
    expect(first('매직 아칸')).toEqual(['아콘 플레이트']);
    expect(first('세크갑')).toEqual(['세이크리드 아머']);
    expect(first('와플')).toEqual(['와이어 플리스']);
    expect(first('뚜껑')).toEqual(['투구']);
  });
});

describe('popular and note attribution', () => {
  it('매직 반지: ★ only on popular variants, variant note attributed once', async () => {
    const { groupHits } = await import('./quick');
    const fmt = createFormatter(catalog);
    const g = quickAppraise(catalog, userRules, '매직 반지').groups[0]!;
    const fam = groupHits(g.hits).find((f) => fmt.familyLines(f, 'ko').core.some((c) => c.text.startsWith('패캐')))!;
    const { extras, notes } = fmt.familyLines(fam, 'ko');
    expect(extras.filter((e) => e.some((l) => l.popular)).map((e) => e.map((l) => l.text).join())).toEqual(['올레 15+', '마나 120']);
    expect(notes).toEqual([{ text: '바하무트링', of: '마나 120' }]);
  });
});

describe('runewords', () => {
  it('죽숨: runes, sockets, bases from rule use', async () => {
    const { searchRunewords } = await import('./runewords');
    const fmt = createFormatter(catalog);
    const [rw] = searchRunewords(catalog, '죽숨');
    expect(rw?.name.ko).toBe('죽어가는 자의 숨결');
    const v = fmt.runewordView(rw!, userRules, 'ko');
    expect(v.runes).toEqual(['벡스', '헬', '엘', '엘드', '조드', '에드']);
    expect(v.sockets).toBe(6);
    expect(v.types).toEqual(['무기']);
    expect(v.bases.map((b) => b.item)).toContain('콜로서스 블레이드');
    expect(v.bases.find((b) => b.item === '콜로서스 블레이드')!.conditions).toEqual(['에테', '6소켓']);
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
    expect(names('트랑')).toHaveLength(5);
    const claws = quickAppraise(catalog, userRules, '트랑장').groups[0]!;
    expect(claws.hits).toHaveLength(1);
    expect(createFormatter(catalog).uniqueOptions(claws.unique!, 'ko').length).toBeGreaterThan(3);
    expect(names('유니크 장갑')).toEqual(['장갑/unique']);
  });
});

describe('registered set/unique rules show up', () => {
  it('세트 벨트 (트랑 벨트 업그레이드 방어) / 유니크 부츠 (골수걸음)', () => {
    expect(quickAppraise(catalog, userRules, '세트 벨트').groups[0]!.hits).toHaveLength(1);
    expect(quickAppraise(catalog, userRules, '유니크 부츠').groups[0]!.hits).toHaveLength(1);
    expect(quickAppraise(catalog, userRules, '골수걸음').groups[0]!.hits).toHaveLength(1);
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
  const fmt = createFormatter(catalog);
  it('FoH 2+ and hammer 2+ conc 1+ cores on war scepter, none on grand scepter', () => {
    const ids = quickAppraise(catalog, userRules, '노말 워 셉터').groups[0]!.hits.map((h) => h.rule.id);
    expect(ids).toContain('normal-scepter-foh~1.1');
    expect(ids).toContain('normal-scepter-hammer-conc~3.3');
    const h = quickAppraise(catalog, userRules, '노말 워 셉터').groups[0]!.hits.find((x) => x.rule.id === 'normal-scepter-foh')!;
    expect(fmt.ruleConditions(h.rule, 'ko', h.check).map((l) => l.text)).toContain('노솟 또는 4~5소켓');
    const gsc = quickAppraise(catalog, userRules, '노말 그랜드 셉터').groups.flatMap((g) => g.hits.map((x) => x.rule.id));
    expect(gsc.filter((id) => id.startsWith('normal-scepter-foh'))).toEqual([]);
  });
});

describe('poison damage display', () => {
  it('shows game value (internal × frames / 256) instead of the internal value', async () => {
    const { resolveMod } = await import('./properties');
    const fmt = createFormatter(catalog);
    const pest = catalog.data.affixes.find((a) => a.frequency > 0 && a.includeTypes.includes('scha') && a.mods.some((m) => m.property === 'dmg-pois' && m.max === 299))!;
    expect(fmt.formatMods(pest.mods.map((m) => resolveMod(catalog, m)), 'ko')).toBe('독 피해 175 (6초)');
    expect(fmt.formatCondition({ stat: 'poisonmaxdam', min: 1, best: 299 }, 'ko')).toBe('최대 독 피해 1+ (으뜸 175)');
  });
});

describe('defense per level', () => {
  it('shows the per-level coefficient (value / 8)', async () => {
    const { uniqueStats } = await import('./uniques');
    const fmt = createFormatter(catalog);
    const u = (key: string) => catalog.data.uniques!.find((x) => x.key === key)!;
    const line = (key: string) => uniqueStats(catalog, u(key)).filter((s) => s.stat === 'item_armor_perlevel').map((s) => fmt.formatStat(s, 'ko'));
    expect(line('Stormshield')).toEqual(['방어력 레벨당 3.75']);
    expect(line("Duriel's Shell")).toEqual(['방어력 레벨당 1.25']);
  });
});
