import { bundledCatalog } from '@jupjup/core/bundled';
import { searchRunewords, uniqueMeets, uniqueSplitStats } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { createFormatter } from './format';
import { fillTemplate, tooltipRow, type TooltipLine } from './tooltip';

const catalog = bundledCatalog();
const fmt = createFormatter(catalog);
const unique = (ko: string) => catalog.data.uniques!.find((u) => u.name.ko === ko && u.spawnable)!;
/** 변동 수치를 **…** 로 */
const marked = (ls: TooltipLine[]) => ls.map((l) => l.spans.map((s) => (s.tone === 'variable' ? `**${s.text}**` : s.text)).join(''));

describe('game tooltip lines', () => {
  it('전쟁 여행자: 게임 문구, 굴림 범위만 variable, descpriority 순', () => {
    expect(marked(fmt.uniqueOptions(unique('전쟁 여행자'), 'ko'))).toEqual([
      '달리기/걷기 속도 +25%',
      '피해 15 - 25 추가',
      '방어력 **+150~190%** 증가',
      '힘 +10',
      '활력 +10',
      '지구력 고갈 속도 40% 감소',
      '공격자가 피해를 **5~10** 받음',
      '마법 아이템 발견 확률 **30~50%** 증가',
    ]);
  });
  it('text = spans joined, 내부 스탯 이름(maxdurability) 없음', () => {
    const ls = fmt.uniqueOptions(unique('전쟁 여행자'), 'ko');
    for (const l of ls) expect(l.text).toBe(l.spans.map((s) => s.text).join(''));
    expect(ls.map((l) => l.text).join()).not.toMatch(/[a-z_]{5,}/);
  });
  it('소켓 수는 베이스 상한까지만 (원본 값은 알두르의 운율 2~5, 천상의 빛 1~3, 알리바바의 칼날 3)', () => {
    const last = (ko: string) => marked(fmt.uniqueOptions(unique(ko), 'ko')).at(-1);
    expect(['알두르의 운율', '천상의 빛', '알리바바의 칼날', '룬 지배자'].map(last)).toEqual(['홈 있음 (**2~3**)', '홈 있음 (**1~2**)', '홈 있음 (2)', '홈 있음 (**3~5**)']);
  });
  it('템플릿의 부호도 변동 수치 조각에 (그리폰의 눈 -15~20%)', () => {
    expect(marked(fmt.uniqueOptions(unique('그리폰의 눈'), 'ko'))).toContain('적의 번개 저항 **-15~20%**');
  });
  it('네 저항 / 네 능력치는 한 줄, 클래스 전용 기술', () => {
    expect(marked(fmt.uniqueOptions(unique('마라의 만화경'), 'ko'))).toEqual(expect.arrayContaining(['모든 기술 +2', '모든 저항 **+20~30**']));
    const [rw] = searchRunewords(catalog, '죽숨');
    const opts = marked(fmt.runewordView(rw!, [], 'ko').options);
    expect(opts).toEqual(expect.arrayContaining(['모든 능력치 +30', '피해 **+350~400%** 증가', '적 처치 시 50% 확률로 20 레벨 맹독 확산 시전']));
    expect(fmt.uniqueOptions(catalog.data.uniques!.find((u) => u.key === "Trang-Oul's Claws")!, 'ko').map((l) => l.text)).toContain('저주 +2 (강령술사 전용)');
  });
  it('오라·충전·레벨 비례', () => {
    const [inf] = searchRunewords(catalog, '무한');
    const opts = fmt.runewordView(inf!, [], 'ko').options.map((l) => l.text);
    expect(opts).toContain('장착 시 12 레벨 선고 오라 효과 적용');
    expect(opts).toContain('21 레벨 회오리 갑옷 (충전 30/30회)');
    expect(opts).toContain('활력 레벨당 0.5');
  });
  it('명중률 계열 레벨 비례는 ÷ 2, 클래스 트리에 없는 스킬도 이름으로', () => {
    const text = (ko: string) => fmt.uniqueOptions(unique(ko), 'ko').map((l) => l.text);
    expect(text('수리뿔')).toContain('명중률 레벨당 6');
    expect(text('지옥불 횃불').join()).toContain('화염폭풍');
    const [met] = searchRunewords(catalog, '탈태');
    const opts = fmt.runewordView(met!, [], 'ko').options.map((l) => l.text).join();
    expect(opts).toContain('곰의 징표');
    expect(opts).toContain('늑대의 징표');
  });
  it('무작위 기술: min~max 는 클래스·스킬 번호 범위, 레벨은 3 고정 (사용자 확인 2026-12-13)', () => {
    const line = (ko: string, mode: 'ko' | 'en', has: RegExp) => fmt.uniqueOptions(unique(ko), mode).find((l) => has.test(l.text))!;
    expect(line('지옥불 횃불', 'ko', /무작위/)).toMatchObject({ text: '무작위 직업의 기술 레벨 +3', name: '무작위 직업의 기술 레벨' });
    expect(line('지옥불 횃불', 'en', /Random/).text).toBe("+3 to a Random Class' Skill Levels");
    expect(line('오르무스의 장포', 'ko', /무작위/).text).toBe('+3 무작위 원소술사 기술 (원소술사 전용)');
    expect(line('오르무스의 장포', 'en', /random/).text).toBe('+3 to a random Sorceress Skill (Sorceress Only)');
    for (const u of ['지옥불 횃불', '오르무스의 장포']) expect(fmt.uniqueOptions(unique(u), 'ko').map((l) => l.text).join()).not.toMatch(/0~7|36~60/);
  });
  it('both 모드: 한글 문구 + 영문은 full', () => {
    const l = fmt.uniqueOptions(unique('전쟁 여행자'), 'both').find((x) => x.text.startsWith('방어력'))!;
    expect(l.full).toBe('+150~190% Enhanced Defense');
    expect(fmt.uniqueOptions(unique('전쟁 여행자'), 'en')[2]!.text).toBe('+150~190% Enhanced Defense');
  });
  it('fillTemplate: %% after a value joins the value span', () => {
    expect(fillTemplate('방어력 %+d%% 증가', [{ kind: 'num', min: 150, max: 190 }], 'ko')).toEqual([
      { text: '방어력 ' },
      { text: '+150~190%', tone: 'variable' },
      { text: ' 증가' },
    ]);
    expect(fillTemplate('힘 %+d', [{ kind: 'num', min: 10, max: 10 }], 'ko')).toEqual([{ text: '힘 +10' }]);
  });
  it('레벨 비례: "레벨당" 은 빼고 수치만 variable', () => {
    expect(fillTemplate('생명력 %+d', [{ kind: 'perlevel', min: 1, max: 1.5 }], 'ko')).toEqual([
      { text: '생명력 레벨당 ' },
      { text: '1~1.5', tone: 'variable' },
    ]);
    expect(fillTemplate('%+d to Life', [{ kind: 'perlevel', min: 1, max: 1.5 }], 'en')).toEqual([
      { text: '1~1.5', tone: 'variable' },
      { text: ' per level to Life' },
    ]);
  });
});

describe('무작위 옵션 (다음 중 하나)', () => {
  const tree = (ko: string, mode: 'ko' | 'both' | 'en') => fmt.uniqueOptions(unique(ko), mode);
  const pick = (ko: string, mode: 'ko' | 'both' | 'en') => tree(ko, mode).find((l) => l.children)!;

  it('오팔맥: 게임 순서 자리에 묶고, 후보마다 한 줄', () => {
    expect(marked(tree('오팔맥', 'ko'))).toEqual([
      '공격 시 2% 확률로 15 레벨 화염 파도 시전',
      '시전 속도 +10%',
      '다음 중 하나',
      '모든 저항 **+6~8**',
      '적 처치 시 생명력 **+1~3**',
      '적 처치 시 마나 **+1~3**',
    ]);
    expect(marked(pick('오팔맥', 'ko').children!)).toEqual([
      '피해 **+20~40%** 증가',
      '마법 기술 피해 **+3~5%**',
      '화염 기술 피해 **+3~5%**',
      '냉기 기술 피해 **+3~5%**',
      '번개 기술 피해 **+3~5%**',
      '독 기술 피해 **+3~5%**',
    ]);
  });
  it('오팔맥 en·both: 공식 문구 그대로', () => {
    const en = ['+20~40% Enhanced Damage', ...['Magic', 'Fire', 'Cold', 'Lightning', 'Poison'].map((x) => `+3~5% to ${x} Skill Damage`)];
    expect(pick('오팔맥', 'en').children!.map((l) => l.text)).toEqual(en);
    const both = pick('오팔맥', 'both').children!;
    expect(both.map((l) => l.full)).toEqual(en);
    expect(both[1]!.text).toBe('마법 기술 피해 +3~5%');
  });
  it('망령걸음: param 범위(21~23)의 세 기술 트리', () => {
    expect(pick('망령걸음', 'ko').children!.map((l) => l.text)).toEqual(['악마', '기괴', '혼돈'].map((x) => `${x} 기술 +1 (악마술사 전용)`));
    expect(pick('망령걸음', 'en').children!.map((l) => l.text)).toEqual(['Demon', 'Eldritch', 'Chaos'].map((x) => `+1 to ${x} Skills (Warlock Only)`));
    expect(pick('망령걸음', 'both').children![0]!.full).toBe('+1 to Demon Skills (Warlock Only)');
  });
  it('망령걸음: 기술 옵션은 게임처럼 맨 위', () => {
    expect(tree('망령걸음', 'ko').map((l) => l.text)).toEqual(['다음 중 하나', '달리기/걷기 속도 +30%', '타격 회복 속도 +20%', '방어력 +40~60', '민첩 +10~15', '마력 +10~15']);
  });
  it('망령걸음 판정: 세 트리 모두 가능하지만 합산해서 +2 가 되지는 않는다', () => {
    const stats = uniqueSplitStats(catalog, unique('망령걸음'));
    for (const param of [21, 22, 23]) expect(uniqueMeets(stats, { stat: 'item_addskill_tab', param, min: 1 })).toBe(true);
    expect(uniqueMeets(stats, { stat: 'item_addskill_tab', min: 2 })).toBe(false);
  });
  it('도적의 활: 어떤 기술인지 데이터에 없어 묶음을 숨긴다 (빈 "다음 중 하나" 없음)', () => {
    for (const mode of ['ko', 'both', 'en'] as const) expect(tree('도적의 활', mode).some((l) => l.children || l.text === '다음 중 하나')).toBe(false);
    expect(tree('도적의 활', 'ko')).toHaveLength(6);
  });
  it('무작위 묶음이 없는 세트·유니크·룬워드에는 하위 줄이 없다', () => {
    const picked = catalog.data.uniques!.filter((u) => u.spawnable && fmt.uniqueOptions(u, 'ko').some((l) => l.children));
    expect(picked.map((u) => u.name.ko).sort()).toEqual(['망령걸음', '오팔맥']);
    expect(catalog.data.runewords!.some((rw) => fmt.runewordView(rw, [], 'ko').options.some((l) => l.children))).toBe(false);
  });
  it('Row: 묶음 제목은 복사 이름이 없고 후보 줄은 정식 옵션명', () => {
    const row = tooltipRow(pick('오팔맥', 'ko'));
    expect(row.copy).toBeUndefined();
    expect(row.children!.map((c) => c.copy)).toEqual(['피해 증가', '마법 기술 피해', '화염 기술 피해', '냉기 기술 피해', '번개 기술 피해', '독 기술 피해']);
  });
  it('데스크톱 전체 옵션 패널의 한 줄 표시', () => {
    expect(fmt.uniqueSummary(unique('오팔맥'), 'ko')).toMatch(/적 처치 시 마나 1~3 · 다음 중 하나: 피해 \+20~40% 증가 \/ 마법 기술 피해/);
    expect(fmt.uniqueSummary(unique('도적의 활'), 'ko')).not.toContain('다음 중 하나');
  });
});
