import { describe, expect, it } from 'vitest';
import { bundledRuleStore, parseRuleFiles } from './bundle';
import { ruleFileContents, storedRules } from './load-rules.test-helper';

describe('번들된 규칙', () => {
  it('저장소의 규칙을 빠짐없이 같은 순서로 읽고, 저장은 할 수 없다', async () => {
    const store = bundledRuleStore(async () => ruleFileContents);
    expect(await store.load()).toEqual(storedRules);
    expect(store.save).toBeUndefined();
  });

  it('형태가 틀리면 어느 파일인지 알려 준다', () => {
    expect(() => parseRuleFiles({ 'magic/ring.json': [{ id: 'x' }] })).toThrow('magic/ring.json');
  });
});
