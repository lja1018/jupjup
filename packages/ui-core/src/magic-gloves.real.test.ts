import { bundledCatalog } from '@jupjup/core/bundled';
import type { TypeNote } from '@jupjup/core';
import { describe, expect, it } from 'vitest';
import { userRules } from '../../core/src/rules/load-rules.test-helper';
import notes from '../../rules/notes.json';
import { appraiseScreen } from './appraise-screen';
import { slotTexts } from './card-text.test-helper';

const catalog = bundledCatalog();
const items = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.flatMap((g) => g.items);

describe('매직 장갑 (사용자 2026-12-28)', () => {
  it('용도 자벨마, 필수는 투창 3 + 공속 20, 메모는 한 줄', () => {
    const [glove, ...rest] = items('매직 장갑');
    expect(rest).toEqual([]);
    expect([glove!.title, glove!.subtitle]).toEqual(['자벨마', '투창과 창 3 + 공속 20']);
    expect(slotTexts(glove!.card!)).toEqual([['접두 1개', '투창과 창 3 [창기병의]'], ['접미 1개', '공속 20 [날렵함의]']]);
    expect(glove!.card!.blocks.flatMap((b) => (b.kind === 'notes' ? b.items : []))).toEqual(['요구 힘 높으면 값어치 하락']);
  });
  it.each(['자벨마', '자벨마 장갑', '매직 자벨마 장갑'])('%s 로 찾는다', (query) => {
    expect(items(query).map((x) => x.key)).toContain('magic-gloves-3jav-ias20');
  });
});
