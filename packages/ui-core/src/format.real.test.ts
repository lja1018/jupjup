import { bundledCatalog } from '@jupjup/core/bundled';
import { groupHits, quickAppraise, resolveMod, searchRunewords, uniqueStats } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import { createFormatter, slotRowTitle } from './format';

const catalog = bundledCatalog();
const fmt = createFormatter(catalog);

describe('rule conditions', () => {
  it('매직 모너크: example affixes', () => {
    const hit = quickAppraise(catalog, userRules, '매직 모너크').groups[0]!.hits[0]!;
    expect(fmt.ruleHow(hit.check, 'ko')).not.toBe('');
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
    expect(combat.text).toBe('힘+민+피÷3+어레÷5+민뎀×1.5 70+');
    expect(combat.full).toBe('힘·민첩 1당 1점, 생명력 3당 1점, 명중률 5당 1점, 최소 피해 1당 1.5점 — 합계 70점 이상');
    const boots = quickAppraise(catalog, userRules, '레어 신발').groups[0]!.hits.flatMap((h) => fmt.ruleConditions(h.rule, 'ko', h.check));
    expect(boots.map((l) => l.text)).toContain('레지합 80+ (120)');
    expect(boots.find((l) => l.text.startsWith('레지합('))?.text).toBe('레지합(라레·콜레·포레) (120)');
  });
  it('출처 종류·접사 이름 (매직 모너크 4소켓 + 쌍패)', () => {
    const h = quickAppraise(catalog, userRules, '매직 모너크').groups[0]!.hits.find((x) => x.rule.id === 'magic-shield-4os~1.1')!;
    expect(fmt.ruleConditions(h.rule, 'ko', h.check).map((c) => [c.text, c.slots?.join(), c.via])).toEqual([
      ['4소켓', 'prefix', '보석공의'],
      ['쌍패', 'suffix', '차폐의'],
    ]);
  });
  it('ruleConditions lists sockets / ethereal', () => {
    const g = quickAppraise(catalog, userRules, '노멀 에테 콜로서스 블레이드').groups[0]!;
    const h = g.hits.find((x) => x.rule.id === 'normal-colossus-blade-5os-eth')!;
    expect(fmt.ruleConditions(h.rule, 'ko', h.check).map((c) => c.text)).toEqual(['에테', '5소켓']);
    expect(fmt.ruleConditions(h.rule, 'ko', h.check)[0]!.full).toBe('에테리얼');
  });
  it('노솟 또는 4~5소켓 (워 셉터)', () => {
    const h = quickAppraise(catalog, userRules, '노말 워 셉터').groups[0]!.hits.find((x) => x.rule.id === 'normal-scepter-foh')!;
    expect(fmt.ruleConditions(h.rule, 'ko', h.check).map((l) => l.text)).toContain('노솟 또는 4~5소켓');
  });
  it('상급 에테 콜블: 으뜸 and colored wording', () => {
    const sup = quickAppraise(catalog, userRules, '상급 에테 콜블').groups.find((g) => g.quality === 'superior')!;
    expect(sup.hits.flatMap((h) => fmt.ruleConditions(h.rule, 'ko', h.check)).map((c) => c.text)).toContain('증뎀 15');
    expect(fmt.formatCondition({ stat: 'firemaxdam', min: 1, colored: true }, 'ko', true)).toBe('파뎀 (색 변경)');
  });
  it('함성검: 색 조건 옆에 그 접미사의 색 이름', () => {
    const look = userRules.filter((r) => r.id.startsWith('magic-sword-3warcry-2os~') && r.wanted.some((w) => w.colored));
    const line = (mode: 'ko' | 'en') => look.map((r) => fmt.ruleConditions(r, mode)[1]!.text);
    expect(line('ko')).toEqual([
      '라흡 (Crystal Red)', '마흡 (Crystal Red)', '힘 (Dark Gold)',
      '적중 시 번개 파장 (Crystal Blue)', '공격 시 얼음살 (Light Blue)', '공격 시 번개 (Crystal Blue)',
      '맥뎀 (Black)', '민뎀 (Black)', '파뎀 (Dark Red)', '콜뎀 (Dark Blue)', '독뎀 (Dark Green)', '라뎀 (Dark Yellow)',
    ]);
    expect(line('en')).toContain('Maximum Fire Damage (Dark Red)');
    // 공속 40 은 함성검에만 색 이름 (사용자 2026-12-20)
    const ias = (id: string) => fmt.ruleConditions(userRules.find((r) => r.id === id)!, 'ko').map((l) => l.text);
    expect(ias('magic-sword-3warcry-ias40')).toContain('공속 40 (Dark Yellow)');
    expect(ias('magic-melee-ed300-ias40')).toContain('공속 40');
    // '매직 검' 에서도 일반 공속 40 묶음이 아니라 함성검 묶음에 들어간다
    const fams = groupHits(quickAppraise(catalog, userRules, '매직 검').groups[0]!.hits);
    const fam = fams.find((f) => f.variants.some((h) => h.rule.id === 'magic-sword-3warcry-ias40'))!;
    expect(fam.variants.every((h) => h.rule.id.startsWith('magic-sword-3warcry-'))).toBe(true);
    expect(fmt.ruleConditions(look[0]!, 'ko')[1]!.full).toContain('(Crystal Red)');
  });
});

describe('condition wording', () => {
  it('리콰 is shown like the game text', () => {
    expect(fmt.formatCondition({ stat: 'item_req_percent', max: -15 }, 'ko')).toBe('착용 조건 -15% 이하');
    expect(fmt.formatCondition({ stat: 'item_req_percent', max: -30, best: -30 }, 'ko')).toBe('착용 조건 -30% (으뜸)');
    expect(fmt.formatCondition({ stat: 'item_fastergethitrate', min: 17, best: 17 }, 'ko')).toBe('타격 회복 속도 17 (으뜸)');
    expect(fmt.formatCondition({ stat: 'item_skillonattack', param: 53, min: 1, chance: 8 }, 'ko')).toBe('공격 시 8% 확률 연쇄 번개');
    expect(fmt.formatCondition({ stat: 'item_skillonhit', param: 66, min: 1, best: 1 }, 'ko')).toBe('적중 시 피해 증폭');
    expect(fmt.formatCondition({ stat: 'item_skillongethit', param: 44, min: 5 }, 'ko')).toBe('피격 시 서릿발 레벨 5+');
    // 수치 무관 (min 1): 최대치만 괄호로, 모르거나 1 뿐이면 이름만 — "피 1+" 금지
    expect(fmt.formatCondition({ stat: 'maxhp', min: 1, best: 20 }, 'ko', true)).toBe('피 (20)');
    expect(fmt.formatCondition({ stat: 'maxhp', min: 1 }, 'ko', true)).toBe('피');
    expect(fmt.formatCondition({ stat: 'item_addskill_tab', min: 1, best: 1 }, 'ko', true)).toBe('기술 트리');
    expect(fmt.formatCondition({ stat: 'tohit', min: 1, best: 20 }, 'ko', true)).toBe('어레 (20)');
    expect(fmt.formatCondition({ stat: 'fireresist', sumStats: ['fireresist', 'lightresist', 'coldresist', 'poisonresist'], min: 1 }, 'ko', true)).toBe('레지합');
    expect(fmt.formatCondition({ stat: 'maxhp', min: 1, best: 20 }, 'ko')).toBe('생명력 (수치 무관, 으뜸 20)');
    expect(fmt.formatCondition({ stat: 'maxhp', min: 1 }, 'ko')).toBe('생명력 (수치 무관)');
    // 최대치보다 낮은 값도 인정: 화면은 숫자만, 툴팁은 "으뜸" 까지
    expect(fmt.formatCondition({ stat: 'maxhp', min: 40, best: 80 }, 'ko', true)).toBe('피 40+ (80)');
    expect(fmt.formatCondition({ stat: 'maxhp', min: 40, best: 80 }, 'ko')).toBe('생명력 40+ (으뜸 80)');
  });
});

describe('popular and note attribution', () => {
  it('매직 반지: ★ only on popular variants, variant note attributed once', () => {
    const g = quickAppraise(catalog, userRules, '매직 반지').groups[0]!;
    const fam = groupHits(g.hits).find((f) => fmt.familyLines(f, 'ko').core.some((c) => c.text.startsWith('패캐')))!;
    const { extras, notes } = fmt.familyLines(fam, 'ko');
    expect(extras.filter((e) => e.some((l) => l.popular)).map((e) => e.map((l) => l.text).join())).toEqual(['올레 15+', '마나 120']);
    expect(notes).toEqual([{ text: '바하무트링', of: '마나 120' }]);
  });
});

describe('runeword view', () => {
  it('죽숨: runes, sockets, bases from rule use', () => {
    const [rw] = searchRunewords(catalog, '죽숨');
    const v = fmt.runewordView(rw!, userRules, 'ko');
    expect(v.runes).toEqual(['벡스', '헬', '엘', '엘드', '조드', '에드']);
    expect(v.sockets).toBe(6);
    expect(v.types).toEqual(['무기']);
    expect(v.bases.map((b) => b.item)).toContain('콜로서스 블레이드');
    expect(v.bases.find((b) => b.item === '콜로서스 블레이드')!.rules.map((r) => r.core.map((c) => c.text))).toEqual([['에테', '6소켓']]);
  });

  it('소집: 같은 베이스는 한 번, 규칙마다 필수 한 줄, 선호는 베이스마다 한 번', () => {
    const v = fmt.runewordView(searchRunewords(catalog, '소집')[0]!, userRules, 'ko');
    const items = v.bases.map((b) => b.item);
    expect(new Set(items).size).toBe(items.length);
    const scepter = v.bases.find((b) => b.item.startsWith('워 셉터'))!;
    expect(scepter.rules.map((r) => r.core.map((c) => c.text).join(' + '))).toEqual([
      '천상의 주먹 2+ (3) + 노솟 또는 4~5소켓',
      '축복받은 망치 2+ (3) + 집중 (3) + 노솟 또는 4~5소켓',
      '축복받은 망치 3+ + 천상의 주먹 3+ + 노솟 또는 4~5소켓',
      '원기 3+ + 노솟 또는 5소켓',
    ]);
    expect(scepter.extras.map((e) => e.map((c) => c.text).join(' + '))).toEqual(['속죄 (3)', '선고 (3)', '광신 (3)', '열의 (3)', '원기 (3)', '정화 (3)', '명상 (3)', '구원 (3)', '신성한 충격 (3)', '신성한 불꽃 (3)', '신성한 빙결 (3)']);
  });

  it('대표 조합이 이 룬워드 용도가 아니면 후보는 다음 중 하나 (기억)', () => {
    const v = fmt.runewordView(searchRunewords(catalog, '기억')[0]!, userRules, 'ko');
    expect(v.bases).toHaveLength(1);
    expect(v.bases[0]!.rules).toHaveLength(1);
    expect(v.bases[0]!.rules[0]!.picks.map((p) => p.map((c) => c.text).join(' + '))).toEqual(['얼어붙은 갑옷', '오한 갑옷', '냉기 갑옷', '뇌우']);
    expect(v.bases[0]!.extras).toEqual([]);
  });

  it('필수가 같은 규칙은 한 줄로 (역병 클러: 흐리기 3+)', () => {
    const v = fmt.runewordView(searchRunewords(catalog, '역병')[0]!, userRules, 'ko');
    for (const b of v.bases) {
      const cores = b.rules.map((r) => r.core.map((c) => c.text).join(' + '));
      expect(new Set(cores).size, b.item).toBe(cores.length);
    }
  });
});

describe('unique options', () => {
  it('트랑장: fixed options', () => {
    const claws = quickAppraise(catalog, userRules, '트랑장').groups[0]!;
    expect(fmt.uniqueOptions(claws.unique!, 'ko').length).toBeGreaterThan(3);
  });
});

describe('row titles', () => {
  it('reads naturally', () => {
    const pre = { slot: 'prefix' as const, label: '접두', items: [] };
    const all = { slot: 'all' as const, label: '', items: [] };
    expect(slotRowTitle(pre, 'core', false)).toBe('필수 접두');
    expect(slotRowTitle(pre, 'extra', false)).toBe('다음 접두 중 하나');
    expect(slotRowTitle(pre, 'extra', true)).toBe('선호 접두');
    expect(slotRowTitle(all, 'extra', true)).toBe('선호');
    expect(slotRowTitle(all, 'extra', false)).toBe('다음 중 하나');
  });
});

describe('poison damage display', () => {
  it('shows game value (internal × frames / 256) instead of the internal value', () => {
    const pest = catalog.data.affixes.find((a) => a.frequency > 0 && a.includeTypes.includes('scha') && a.mods.some((m) => m.property === 'dmg-pois' && m.max === 299))!;
    expect(fmt.formatMods(pest.mods.map((m) => resolveMod(catalog, m)), 'ko')).toBe('독 피해 175 (6초)');
    expect(fmt.formatCondition({ stat: 'poisonmaxdam', min: 1, best: 299 }, 'ko', true)).toBe('독뎀 (175)');
    expect(fmt.formatCondition({ stat: 'poisonmaxdam', min: 1, best: 299 }, 'en', true)).toBe('Maximum Poison Damage (175)');
    expect(fmt.formatCondition({ stat: 'poisonmaxdam', min: 1, best: 299 }, 'ko')).toBe('최대 독 피해 (수치 무관, 으뜸 175)');
  });
});

describe('defense per level', () => {
  it('shows the per-level coefficient (value / 8)', () => {
    const u = (key: string) => catalog.data.uniques!.find((x) => x.key === key)!;
    const line = (key: string) => uniqueStats(catalog, u(key)).filter((s) => s.stat === 'item_armor_perlevel').map((s) => fmt.formatStat(s, 'ko'));
    expect(line('Stormshield')).toEqual(['방어력 레벨당 3.75']);
    expect(line("Duriel's Shell")).toEqual(['방어력 레벨당 1.25']);
  });
});
