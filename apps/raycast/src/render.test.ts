import { describe, expect, it } from 'vitest';
import { fcrScreen } from '@jupjup/ui-core';
import { fcrMarkdown } from './render';

describe('광패 markdown', () => {
  const screen = fcrScreen('ko');
  it('설명 원문 + 광패 뜻, "~" 는 취소선이 되지 않게', () => {
    const md = fcrMarkdown(screen, screen.rows.find((r) => r.title === '어쌔')!);
    expect(md).toContain('## 어쌔 패캐 17\n\n어쌔신\n\n15도 사용하지만 광패라고 부르지 않음. 17\\~18을 많이 찾음.');
    expect(md).toContain('고정 5\\~10 + 접사 10 = 15\\~20');
  });
  it('워록: 설명 없이 이름·수치만', () => {
    expect(fcrMarkdown(screen, screen.rows.find((r) => r.title === '워록')!)).toMatch(/^## 워록 패캐 20\n\n악마술사\n\n---/);
  });
});
