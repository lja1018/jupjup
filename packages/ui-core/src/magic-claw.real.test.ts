import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';
import type { Card } from './layout';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);
const card = (query: string, title: string) => items(query).find((x) => x.title === title)!.card!;
const memo = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));
const uses = (query: string) => items(query).map((x) => x.title).filter((x) => /[가-힣]+ 클러|PK|상악|극트랩씬/.test(x)).sort();
const TALONS = '- 그레이터 탤런이 스탯 요구치가 낮아 더 선호';

describe('매직 클러 (사용자 2026-12-28)', () => {
  it('극트랩씬과 사냥 극뎀은 카드 한 장, 접두는 둘 중 하나', () => {
    const c = card('매직 클러', '극트랩씬 · 사냥 극뎀');
    expect(slotTexts(c)).toEqual([
      ['접두 1개', '덫 3 [약삭빠른]', '암살자 2 [마녀사냥꾼의]'],
      ['접미 1개', '- 공속 40 [기민의]'],
      ['스태프 최대 3개', '번개 파수기 3', '- 칼날 방패   정신 폭발'],
      ['소켓', '- 2소켓(L)'],
    ]);
    expect(memo(c).slice(1)).toEqual([TALONS, '번개 파수기 합산 5 이상']);
  });
  it('버프 클러만 모든 클러, 나머지는 탤런 계열만', () => {
    for (const q of ['매직 그레이터 탤런', '매직 루닉 탤런']) expect(uses(q), q).toEqual(['PK', '극트랩씬 · 사냥 극뎀', '버프 클러', '상악']);
    expect(uses('매직 수웨이야')).toEqual(['버프 클러']);
    expect(memo(card('매직 클러', '버프 클러'))).not.toContainEqual(expect.stringContaining('그레이터 탤런'));
  });
  it('상악은 공속도 필수, 근접 무기 공통 조합(증뎀 300·풀스옵 + 공속 40)은 클러에 나오지 않는다', () => {
    const c = card('매직 클러', '상악');
    expect(slotTexts(c)).toEqual([
      ['접두 1개', '풀스옵 [바보의]'],
      ['접미 1개', '공속 30↑ [빠름의, 기민의]'],
      ['스태프 최대 3개', '- 정신 폭발   번개 파수기   무기 막기   그림자 달인'],
      ['소켓', '2소켓(L)'],
    ]);
    expect(items('매직 클러').map((x) => x.title).sort()).toEqual(['PK', '극트랩씬 · 사냥 극뎀', '버프 클러', '상악']);
    for (const q of ['매직 수웨이야', '매직 카타르']) expect(items(q).filter((x) => /공속 40/.test(`${x.title} ${x.subtitle}`)), q).toEqual([]);
  });
  it.each(['매직 클러', '레어 클러', '노말 클러'])('%s: 베이스 클러의 "기준 없음" 이 따라 나오지 않는다', (query) => {
    const { groups } = appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' });
    expect(groups).toHaveLength(1);
    expect(groups[0]!.empty).toBeUndefined();
  });
  it('탤런 설명은 베이스 바로 아래에 들여 쓴다. 베이스 줄이 없으면 그냥 첫 줄', () => {
    for (const title of ['PK', '상악', '극트랩씬 · 사냥 극뎀']) expect(memo(card('매직 그레이터 탤런', title))[0], title).toBe(TALONS.slice(2));
    for (const title of ['PK', '상악', '극트랩씬 · 사냥 극뎀']) expect(memo(card('매직 클러', title)).slice(0, 2), title).toEqual([expect.stringMatching(/^베이스: /), TALONS]);
  });
  it('앞 문장에 딸린 설명은 "- " 로 (한 단 들여 쓴다)', () => {
    const lines = memo(card('매직 클러', '상악'));
    expect(lines[lines.indexOf('2솟에 우움 작') + 1]).toBe('- 상처 악화 확률과 명중률을 높여 짤딜을 넣는 용도');
  });
});
