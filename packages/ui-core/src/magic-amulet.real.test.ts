import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) =>
  appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' })
    .groups.filter((g) => g.key === 'type:amul:magic')
    .flatMap((g) => g.items);

describe('매직 목걸이 (사용자 2026-12-28)', () => {
  const SUFFIXES = ['패캐 10 [수습생의]', '피 100 [고래의]', '피해 25 감소 [영생의]', '삥 80 [부의]'];
  // 용도 이름이 없는 두 장은 옵션이 제목이 된다
  const CARDS: [string, string[][]][] = [
    ['체라소서', [['접두 1개', '번개 3 [강한]'], ['접미 1개', ...SUFFIXES]]],
    ['화염소서·인챈 소서', [['접두 1개', '화염 3 [화산의]'], ['접미 1개', ...SUFFIXES]]],
    ['냉기소서·블리 소서', [['접두 1개', '냉기 3 [빙하]'], ['접미 1개', ...SUFFIXES]]],
    ['피스트딘', [['접두 1개', '전투 3 [장미 낙인의]'], ['접미 1개', ...SUFFIXES]]],
    ['독넥·본넥', [['접두 1개', '독과 뼈 3 [맹독]'], ['접미 1개', ...SUFFIXES]]],
    ['트랩씬', [['접두 1개', '덫 3 [약삭빠른]'], ['접미 1개', ...SUFFIXES]]],
    ['엘리드루', [['접두 1개', '원소 3 [가이아]'], ['접미 1개', ...SUFFIXES]]],
    // 삥 80 은 삥바바 카드에
    ['함성바바', [['접두 1개', '함성 3 [메아리치는]'], ['접미 1개', ...SUFFIXES.slice(0, 3)]]],
    ['삥바바', [['접두 1개', '함성 3 [메아리치는]'], ['접미 1개', '삥 80 [부의]']]],
    ['워록', [['접두 1개', '혼돈 3 [격한]', '악마 3 [고약한]', '기괴 3 [금지된]'], ['접미 1개', ...SUFFIXES]]],
    ['기괴 3', [['접두 1개', '기괴 3 [금지된]'], ['접미 1개', '충전 순간이동 [순간이동의]', '힘 30 [아틀라스의]']]],
    ['매찬 15 + 매찬 35', [['접두 1개', '매찬 15 [우연한]'], ['접미 1개', '매찬 35 [운의]']]],
  ];

  it('카드 12장: 부분 스킬 3 + 접미 하나, 매찬 50 은 접두·접미로 나눠서', () => {
    expect(items('매직 목걸이').map((x) => [x.title, slotTexts(x.card!)])).toEqual(CARDS);
  });

  it.each([
    ['인챈 소서', '화염소서·인챈 소서'],
    ['화염소서', '화염소서·인챈 소서'],
    ['블리 소서', '냉기소서·블리 소서'],
    ['냉기소서', '냉기소서·블리 소서'],
  ])('두 이름 모두로 찾는다: %s', (query, title) => {
    expect(items(query).map((x) => x.title)).toEqual([title]);
  });
});
