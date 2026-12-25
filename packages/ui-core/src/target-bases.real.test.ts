import { describe, expect, it } from 'vitest';
import { bundledCatalog } from '@jupjup/core/bundled';
import { storedRules } from '../../core/src/rules/load-rules.test-helper';
import { appraiseScreen } from './appraise-screen';
import type { Card } from './layout';

const catalog = bundledCatalog();
const groups = (query: string) => appraiseScreen(catalog, { query, rules: storedRules, notes: [], mode: 'ko' }).groups;
const head = (c: Card) => { const b = c.blocks[0]!; return b.kind === 'line' ? b.line : b.kind === 'image' ? b.beside![0]! : undefined; };
const notes = (c: Card) => c.blocks.flatMap((b) => (b.kind === 'notes' ? b.items.map((n) => n.replaceAll('\u00a0', ' ')) : []));

/** 대상 베이스: 이름 옆에 개수, 참고 맨 앞에 이름 (사용자 2026-12-25) */
describe('대상 베이스 표시', () => {
  it('종류로 묶인 규칙: (N종) + 베이스 나열, 복사는 이름만', () => {
    const [bow, shadow] = groups('신뢰마');
    expect(bow!.header.title).toBe('아마존 활 (2종) · 노멀');
    const card = bow!.items[0]!.card!;
    expect([head(card)!.text, head(card)!.copy]).toEqual(['아마존 활 (2종) · 신뢰', '아마존 활']);
    expect(notes(card)).toEqual(['베이스: 그랜드 메이트런 보우, 메이트리어컬 보우']);
    // 베이스 하나로 나온 묶음은 이미 이름이 제목이다
    expect(shadow!.header.title).toBe('쉐도우 보우 · 노멀');
    expect(notes(shadow!.items[0]!.card!)).toEqual([]);
  });
  it('베이스가 많아도 모두 나열', () => {
    const card = groups('수수께끼 갑옷')[0]!.items[0]!.card!;
    expect(head(card)!.text).toBe('갑옷 (15종) · 수수께끼');
    expect(notes(card)[0]!.split(', ')).toHaveLength(15);
  });
  it('메모의 "베이스: …" 문장은 되풀이하지 않고 나머지 메모는 그대로', () => {
    const items = notes(groups('우움작')[0]!.items[0]!.card!);
    expect(items.filter((n) => n.startsWith('베이스:'))).toEqual(['베이스: 그레이터 탤런, 루닉 탤런']);
    expect(items).toContain('2솟은 우움 작');
  });
  it('베이스를 정하지 않은 규칙·규칙마다 베이스가 다른 묶음에는 쓰지 않는다', () => {
    for (const [q, use] of [['노멀 클러', '드라마 클러'], ['노멀 갑옷', '인내']] as const) {
      const card = groups(q)[0]!.items.find((i) => i.title === use)!.card!;
      expect(head(card)!.text, q).not.toMatch(/\d종/);
      expect(notes(card).some((n) => n.startsWith('베이스:')), q).toBe(false);
    }
  });
});
