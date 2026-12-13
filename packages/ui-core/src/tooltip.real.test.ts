import { bundledCatalog } from '@jupjup/core/bundled';
import { searchRunewords } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { createFormatter } from './format';
import { fillTemplate, type TooltipLine } from './tooltip';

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
