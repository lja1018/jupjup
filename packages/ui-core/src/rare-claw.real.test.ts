import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const rare = (query: string) =>
  appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' })
    .groups.filter((g) => g.key.endsWith(':rare'))
    .flatMap((g) => g.items);
const titles = (query: string) => rare(query).map((x) => x.title).sort();
const slots = (title: string) => slotTexts(rare('레어 클러').find((x) => x.title === title)!.card!);

const SKILLS = ['천둥의 손톱', '용의 비상', '정신 폭발', '무기 막기', '흐리기', '맹독', '그림자 달인', '번개 파수기', '죽음 파수기', '칼날 방패', '불의 파동'];
/** 공통 선호 스킬 — 필수인 스킬은 뺀다 */
const common = (required?: string) => `- ${SKILLS.filter((x) => x !== required).join('   ')}`;

describe('레어 클러 (사용자 2027-01-02)', () => {
  it('극트랩씬 · 사냥 극뎀: 암살자 2 + 번개 파수기 3 + 2소켓', () => {
    expect(slots('극트랩씬 · 사냥 극뎀')).toEqual([
      ['접두 최대 3개', '암살자 2   2소켓'],
      ['접미 최대 3개', '- 공속 40'],
      ['스태프 최대 3개', '번개 파수기 3', common('번개 파수기')],
    ]);
  });
  it('상악: 풀스옵 + 공속 40 + 2소켓, 암살자 2 는 선호', () => {
    expect(slots('상악')).toEqual([
      ['접두 최대 3개', '풀스옵   2소켓', '- 암살자 2'],
      ['접미 최대 3개', '공속 40'],
      ['스태프 최대 3개', common()],
    ]);
  });
  it('PK 와 버프 클러', () => {
    expect(slots('PK')).toEqual([
      ['접두 최대 3개', '암살자 2   2소켓'],
      ['접미 최대 3개', '공속 40'],
      ['스태프 최대 3개', '정신 폭발 3', common('정신 폭발')],
    ]);
    expect(slots('버프 클러')).toEqual([
      ['접두 최대 3개', '암살자 2', '- 2소켓'],
      ['스태프 최대 3개', '흐리기 3', common('흐리기')],
    ]);
  });
  it('버프 클러만 모든 클러, 나머지는 탤런 계열만', () => {
    for (const q of ['레어 클러', '레어 그레이터 탤런', '레어 루닉 탤런']) expect(titles(q), q).toEqual(['PK', '극트랩씬 · 사냥 극뎀', '버프 클러', '상악']);
    expect(titles('레어 수웨이야')).toEqual(['버프 클러']);
  });
  it('퀵 로로는 클러에 나오지 않고 다른 근접 무기에는 그대로', () => {
    for (const q of ['레어 클러', '레어 페럴 클러', '레어 카타르']) expect(titles(q), q).not.toContain('퀵 로로');
    expect(titles('퀵 로로')).toEqual(['퀵 로로']);
    expect(titles('레어 버서커 액스')).toContain('퀵 로로');
  });
});
