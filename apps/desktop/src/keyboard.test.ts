import { afterEach, expect, it, vi } from 'vitest';
import { arrowKey, moveFocus } from './keyboard';

const press = (key: string, more: Partial<KeyboardEvent> = {}) => arrowKey({ key, ...more } as KeyboardEvent);
afterEach(() => vi.unstubAllGlobals());

it('↑ = 앞, ↓ = 뒤. 다른 키나 수식키·한글 조합 중에는 옮기지 않는다', () => {
  expect([press('ArrowUp'), press('ArrowDown'), press('ArrowLeft'), press('a')]).toEqual([-1, 1, null, null]);
  for (const more of [{ shiftKey: true }, { metaKey: true }, { ctrlKey: true }, { altKey: true }, { isComposing: true }, { defaultPrevented: true }]) expect(press('ArrowDown', more), JSON.stringify(more)).toBeNull();
});

it('포커스는 한 칸씩, 끝에서는 멈추고, 목록 밖에서는 첫 칸·마지막 칸으로', () => {
  const doc: { activeElement: unknown } = { activeElement: null };
  vi.stubGlobal('document', doc);
  const stops = ['a', 'b', 'c'].map((id) => {
    const el = { id, focus: () => void (doc.activeElement = el) };
    return el;
  }) as unknown as HTMLElement[];
  const move = (step: -1 | 1) => (moveFocus(stops, step), (doc.activeElement as HTMLElement).id);
  expect([move(1), move(1), move(1), move(1), move(-1)]).toEqual(['a', 'b', 'c', 'c', 'b']);
  doc.activeElement = null;
  expect(move(-1)).toBe('c');
  expect(moveFocus([], 1)).toBe(false);
});
