import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '@jupjup/core/bundled';
import { storedRules } from '../../core/src/rules/load-rules.test-helper';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const table = (query: string, key: string) =>
  slotTexts(appraiseScreen(catalog, { query, rules: storedRules, notes: [], mode: 'ko' }).groups.flatMap((g) => g.items).find((i) => i.key === key)!.card!);

describe('에테·소켓은 표의 자기 줄에 (사용자 2026-12-28)', () => {
  it('하나만 필수면 나머지는 선호 칸에', () => {
    for (const [q, key] of [['노멀 창', 'normal-mancatcher-4os'], ['노멀 폴암', 'normal-scythe-4os']] as const) expect(table(q, key), key).toEqual([['소켓', '4소켓'], ['기타', '- 에테']]);
  });
  it('둘 다 필수', () => {
    expect(table('노멀 창', 'normal-matriarchal-spear-6os-eth')).toEqual([['오토', '투창과 창 3'], ['소켓', '6소켓'], ['기타', '에테']]);
  });
  it('다른 조건과 묶인 선호는 떼어 내지 않는다', () => {
    expect(table('노멀 갑옷', 'normal-armor-fort-4os')).toEqual([['소켓', '4소켓'], ['기타', '- 에테 · 방어 750↑']]);
  });
});
