import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const groups = (query: string) => appraiseScreen(bundledCatalog(), { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups;
const CARD = [['접두 최대 3개', '방상 200   2소켓'], ['접미 최대 3개', '쌍패   내회'], ['기타', '에테']];

describe('레어 일반 방패 (사용자 2027-01-01)', () => {
  it('에테 + 내회 + 2소켓 + 쌍패 + 방상 200 카드 한 장, 선호·메모 없음', () => {
    for (const [q, key] of [['레어 방패', 'type:shie:rare'], ['레어 모너크', 'base:uit:rare']] as const) {
      const cards = groups(q).filter((g) => g.key === key).flatMap((g) => g.items.map((i) => i.card!));
      expect(cards.map(slotTexts), q).toEqual([CARD]);
      expect(cards[0]!.blocks.filter((b) => b.kind === 'notes'), q).toEqual([]);
    }
  });
  it('팔라 방패·네크 방패·마법서에는 나오지 않는다', () => {
    for (const q of ['레어 팔라 방패', '레어 네크 방패', '레어 마법서'])
      expect(groups(q).flatMap((g) => g.items.map((i) => i.key)).filter((k) => k.includes('rare-shield-')), q).toEqual([]);
  });
});
