import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '@jupjup/core/bundled';
import { storedRules } from '../../core/src/rules/load-rules.test-helper';
import { appraiseScreen } from './appraise-screen';

const catalog = bundledCatalog();
const lines = (query: string, key: string) =>
  appraiseScreen(catalog, { query, rules: storedRules, notes: [], mode: 'ko' })
    .groups.flatMap((g) => g.items)
    .find((i) => i.key === key)!
    .card!.blocks.flatMap((b) => (b.kind === 'line' ? [b.line] : []));
const spans = (query: string, key: string) => lines(query, key).filter((l) => /무형|소켓/.test(l.text)).map((l) => l.spans?.map((s) => [s.text, s.tone]) ?? [[l.text, l.tone]]);

describe('무형·소켓 한 줄 (사용자 2026-12-25)', () => {
  it('하나만 필수면 필수 뒤에 선호를 잇고 색은 각각', () => {
    for (const [q, key] of [['노멀 창', 'normal-mancatcher-4os'], ['노멀 폴암', 'normal-scythe-4os'], ['노멀 방패', 'normal-paladin-shield-allres40-4os']] as const)
      expect(spans(q, key), key).toEqual([[['4소켓', 'required'], [', 무형 (수리 불가)', 'preferred']]]);
    expect(spans('레어 투구', 'rare-helm-eth-rep-ed200')).toEqual([[['무형 (수리 불가)', 'required'], [', 2소켓', 'preferred']]]);
  });
  it('둘 다 필수면 전처럼 한 색', () => {
    expect(spans('노멀 창', 'normal-matriarchal-spear-6os-eth')).toEqual([[['무형 (수리 불가), 6소켓', 'required']]]);
  });
  it('다른 조건과 묶인 선호는 떼어 내지 않는다', () => {
    expect(lines('노멀 갑옷', 'normal-armor-fort-4os').map((l) => l.text)).toEqual(expect.arrayContaining(['4소켓', '무형 (수리 불가) + 방어력 750 이상']));
  });
});
