import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import type { Card } from './layout';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);
const titles = (query: string) => items(query).map((x) => x.title);
const memo = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []));

describe('매직 갑옷 (사용자 2026-12-28)', () => {
  it('아마존 선호 베이스는 4소켓 카드에만, 다음 줄에 들여 쓴다', () => {
    const [sockets, defense] = items('매직 갑옷');
    expect(memo(sockets!.card!)).toEqual([
      '주로 아마존이 사용하고 요구 힘이 낮은 걸 선호',
      '- 더스크 슈라우드, 와이어 플리스, 웜하이드, 아콘 플레이트',
      '100피 갑옷은 세이크리드 아머도 가능',
    ]);
    expect(memo(defense!.card!)).toEqual(['아주 특정 상황에만 써서 수치가 하나라도 빠지면 안 씀', '세이크리드 아머처럼 기본 방어가 높은 베이스만 의미 있음']);
  });
  it('극딮 갑옷은 엘리트 갑옷만', () => {
    for (const q of ['매직 갑옷', '매직 세이크리드 아머', '매직 더스크 슈라우드']) expect(titles(q), q).toEqual(['4소켓', '극딮 갑옷']);
    expect(titles('매직 오네이트 플레이트')).toEqual(['4소켓']);
    for (const q of ['매직 메이지 플레이트', '매직 퀼티드 아머']) expect(titles(q), q).toEqual([]);
  });
});
