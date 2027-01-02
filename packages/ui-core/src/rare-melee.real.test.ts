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
const slots = (title: string) => slotTexts(rare('레어 근접 무기').find((x) => x.title === title)!.card!);

describe('레어 근접 무기 (사용자 2027-01-03)', () => {
  const rest = [['접미 최대 3개', '공속 40   내회'], ['기타', '에테']];
  it('풀스·극증: 적힌 옵션이 모두 필수', () => {
    expect(slots('풀스')).toEqual([['접두 최대 3개', '풀스옵   증뎀 300   2소켓'], ...rest]);
    expect(slots('극증')).toEqual([['접두 최대 3개', '증뎀 450   2소켓'], ...rest]);
  });
  it('메모 없음 (업그레이드 설명 제거)', () => {
    for (const x of rare('레어 근접 무기')) expect(x.card!.blocks.some((b) => b.kind === 'notes'), x.title).toBe(false);
  });
  it('풀스·극증은 양손만, 한손은 기준을 두지 않는다 (퀵로로는 매직만)', () => {
    expect(titles('레어 근접 무기')).toEqual(['극증', '풀스']);
    expect(titles('레어 글로리어스 액스')).toEqual(['극증', '풀스']);
    for (const q of ['레어 버서커 액스', '레어 미시컬 소드', '레어 단검', '퀵로로']) expect(titles(q), q).toEqual([]);
  });
  it("'레어 풀스옵' 은 활·쇠뇌도 그대로 찾는다", () => {
    const keys = rare('레어 풀스옵').map((x) => x.key);
    for (const k of ['rare-bow', 'rare-crossbow', 'rare-melee']) expect(keys.some((x) => x.startsWith(k)), k).toBe(true);
  });
});
