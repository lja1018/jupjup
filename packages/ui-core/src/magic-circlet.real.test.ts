import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const groups = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups;
const items = (query: string) => groups(query).flatMap((g) => g.items);

describe('매직 써클릿 (사용자 2026-12-28)', () => {
  const SUFFIXES = ['달려 30 [속도의]', '패캐 20 [마술사의]', '피 100 [고래의]', '중감 75 [반발의]', '힘 30 [아틀라스의]', '민 30 [열반의]'];
  const CLASSES: [string, string[]][] = [
    ['아마존', ['아마존 2 [발키리의]']],
    ['소서', ['원소술사 2 [대천사의]', '화염 3 [화산의]', '냉기 3 [빙하]']],
    ['네크', ['강령술사 2 [강령술사의]', '독과 뼈 3 [맹독]', '소환 3 [골렘군주의]']],
    ['팔라', ['성기사 2 [사제의]', '전투 3 [장미 낙인의]', '공격 오라 3 [대원수의]']],
    ['바바', ['야만용사 2 [광전사의]']],
    ['드루', ['드루이드 2 [대변인의]', '소환 3 [지킴이의]', '변신 3 [공동의]', '원소 3 [가이아]']],
    ['어쌔', ['암살자 2 [마녀사냥꾼의]', '덫 3 [약삭빠른]', '무술 3 [검사의]']],
    ['악술', ['악마술사 2 [고위악마]', '악마 3 [고약한]', '기괴 3 [금지된]', '혼돈 3 [격한]']],
  ];
  it('직업마다 카드 한 장: 접두 하나 + 접미 하나', () => {
    const all = items('매직 써클릿');
    expect(all.map((x) => x.title)).toEqual([...CLASSES.map(([use]) => use), '3소켓']);
    for (const [use, prefixes] of CLASSES) expect(slotTexts(all.find((x) => x.title === use)!.card!), use).toEqual([['접두 1개', ...prefixes], ['접미 1개', ...SUFFIXES]]);
  });
  it('3소켓은 접미 11개 중 하나, 두 소켓까지인 코로니트에는 없다', () => {
    const card = items('매직 써클릿').at(-1)!.card!;
    expect(slotTexts(card)[1]!.join('   ').replace(/ \[[^\]]+\]/g, '')).toBe('접미 1개   달려 30   피 100   매찬 35   중감 75   민 30   힘 30   맥뎀 12   민뎀 13   피해 25 감소   패캐 20   삥 80');
    expect(items('매직 코로니트').map((x) => x.title)).toEqual(CLASSES.map(([use]) => use));
  });
  it('직업 이름으로 찾는다', () => {
    for (const use of ['소서', '드루', '악술']) expect(groups(`${use} 써클릿`).filter((g) => g.key === 'type:circ:magic').flatMap((g) => g.items.map((x) => x.title)), use).toEqual([use]);
  });
  it('직업 이름만으로는 다른 결과를 가리지 않는다: 직업 투구·옵션 은어가 먼저', () => {
    for (const q of ['바바 뚜껑', '매직 바바 투구', '바바 헬멧', '드루 뚜껑', '드루 헬름']) {
      expect(groups(q).length, q).toBeGreaterThan(0);
      expect(groups(q).filter((g) => g.key.includes('circ')), q).toEqual([]);
    }
    expect(groups('악술').map((g) => g.key)).toContain('type:grim:magic');
  });
  it('전체 비교에 직업마다 접두가 모두 보인다', () => {
    const rows = groups('매직 써클릿')[0]!.compare!.card.blocks.flatMap((b) => (b.kind === 'table' ? b.rows : []));
    expect(rows.find((r) => r[0]!.text.startsWith('소서'))![1]!.text).toBe('원소술사 2 / 화염 3 / 냉기 3');
  });
});
