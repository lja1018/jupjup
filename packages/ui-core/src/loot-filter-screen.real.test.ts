import { lootFilterBases, parseLootFilter } from '@jupjup/core';
import { bundledCatalog } from '@jupjup/core/bundled';
import { describe, expect, it } from 'vitest';
import { storedRules } from '../../core/src/rules/load-rules.test-helper';
import { INITIAL_LOOT_FILTER_STATE, lootFilterScreen, parseLootFilterState, serializeLootFilterState, type LootFilterScreen, type LootFilterState } from './loot-filter-screen';

const catalog = bundledCatalog();
const bases = lootFilterBases(catalog, storedRules);
const show = (state: LootFilterState, existingText?: string) => lootFilterScreen(catalog, { bases, state, mode: 'ko', ...(existingText ? { existingText } : {}) });
const all = (s: LootFilterScreen) => [...s.options, ...s.picks, ...s.controls];
const choose = (s: LootFilterScreen, id: string) => {
  const o = all(s).find((x) => x.id === id);
  if (!o) throw new Error(`${id} 없음: ${all(s).map((x) => x.id)}`);
  return o;
};
/** 선택지 id 를 차례로 고른 뒤의 화면 */
const walk = (ids: string[], from = INITIAL_LOOT_FILTER_STATE) => ids.reduce((s, id) => show(choose(s, id).next), show(from));
/** 그 유형 질문까지 기본값으로 답한다 */
const until = (title: string) => {
  let s = walk(['begin', 'detail']);
  while (!s.title.startsWith(title)) s = show(choose(s, 'default').next);
  return s;
};
const hiddenIn = (copy: string | undefined, rule: string) => parseLootFilter(copy!)!.rules.find((r) => r.name === rule)?.equipmentItemCode ?? [];

describe('전리품 필터 설문', () => {
  it('시작은 버튼 하나, 다음은 그대로 쓸지', () => {
    expect(show(INITIAL_LOOT_FILTER_STATE).options.map((o) => o.title)).toEqual(['전리품 필터 클립보드 복사']);
    const s = walk(['begin']);
    expect(s.options.map((o) => o.id)).toEqual(['yes', 'detail']);
    expect(hiddenIn(choose(s, 'yes').copy, '매직 투구')).not.toContain('urn');
    expect(show(choose(s, 'yes').next).title).toContain('복사했습니다');
  });

  it('유형별로 묻는다: 한손·양손을 나누고 등급은 매직 → 레어 → 노멀', () => {
    const titles: string[] = [];
    let s = walk(['begin', 'detail']);
    while (s.progress) {
      expect(s.progress.current).toBe(titles.length + 1);
      titles.push(s.title.replace(', 어떻게 할까요?', ''));
      s = show(choose(s, 'default').next);
    }
    expect(titles).toEqual(expect.arrayContaining(['매직 양손 도끼', '매직 한손 도끼', '레어 양손 검', '노멀·상급 갑옷']));
    expect(titles.indexOf('매직 갑옷')).toBeLessThan(titles.indexOf('레어 갑옷'));
    expect(new Set(titles).size).toBe(titles.length);
    expect(titles.filter((t) => /[A-Za-z]/.test(t))).toEqual([]); // 한글 이름이 빠진 유형 없음
    // 전부 그대로 답하면 "예" 와 같은 필터
    expect(choose(s, 'finish').copy).toBe(choose(walk(['begin']), 'yes').copy);
  });

  it('답이 필터에 반영되고, 중간에 거기까지만 복사하고 이어서 할 수 있다', () => {
    const s = show(choose(until('매직 투구'), 'hide').next);
    expect(hiddenIn(choose(s, 'copy-now').copy, '매직 투구')).toEqual(expect.arrayContaining(['urn', 'cap']));
    const copied = show(choose(s, 'copy-now').next);
    expect(show(choose(copied, 'continue').next).title).toBe(s.title);
  });

  it('직접 고르기: 베이스 하나만 제외', () => {
    let s = show(choose(until('매직 투구'), 'pick').next);
    expect(s.picks.find((p) => p.id === 'urn')).toMatchObject({ title: '코로나', shown: true, subtitle: '극딮 뚜껑' });
    s = show(choose(s, 'urn').next);
    expect(s.picks.find((p) => p.id === 'urn')?.shown).toBe(false);
    const hidden = hiddenIn(choose(s, 'copy-now').copy, '매직 투구');
    expect(hidden).toContain('urn');
    expect(hidden).not.toContain('uhm');
    // 이전 질문으로 돌아가면 고른 답이 표시된다
    const back = show(choose(show(choose(s, 'picked').next), 'back').next);
    expect(back.options.filter((o) => o.selected).map((o) => o.id)).toEqual(['pick']);
    expect(Object.keys(choose(back, 'default').next.overrides)).toEqual([]);
  });

  it('규칙이 없는 유형은 기본이 모두 보임이고, 같은 뜻의 답은 한 번만 나온다', () => {
    const boots = until('매직 신발');
    expect(boots.options.map((o) => o.id)).toEqual(['default', 'hide', 'pick']);
    expect(boots.options[0]!.subtitle).toBe('모두 보임 · 규칙 없음');
    expect(until('매직 투구').options[0]!.subtitle).toBe('3/24종 보임 · 극딮 뚜껑');
  });

  it('등급 나머지 건너뛰기', () => {
    expect(walk(['begin', 'detail', 'skip']).title).toMatch(/^레어 /);
    expect(walk(['begin', 'detail', 'skip', 'skip']).title).toMatch(/^노멀·상급 /);
    expect(walk(['begin', 'detail', 'skip', 'skip']).controls.map((c) => c.id)).not.toContain('skip');
  });

  it('저장했다가 다시 열면 시작 화면에서, 지난 세팅으로 복사하거나 이어서 할 수 있다', () => {
    const state = parseLootFilterState(serializeLootFilterState(choose(until('매직 투구'), 'hide').next));
    expect(state.step).toEqual({ kind: 'start' });
    const s = walk(['begin'], state);
    expect(s.options.map((o) => o.id)).toEqual(['yes', 'saved', 'continue', 'detail']);
    expect(hiddenIn(choose(s, 'yes').copy, '매직 투구')).not.toContain('urn'); // 예 = 줍줍 세팅만
    expect(hiddenIn(choose(s, 'saved').copy, '매직 투구')).toContain('urn');
    expect(choose(s, 'detail').next).toMatchObject({ overrides: {}, resume: 0 });
    for (const t of [undefined, null, '', '깨짐', 'null', '[]']) expect(parseLootFilterState(t)).toEqual(INITIAL_LOOT_FILTER_STATE);
  });

  it('쓰던 필터가 있으면 장비 외 규칙을 이어 쓴다', () => {
    const text = JSON.stringify({ name: 'mine', rules: [{ name: '낮은 골드', enabled: true, ruleType: 'hide', filterEtherealSocketed: false, goldFilterValue: 3000 }] });
    const s = show({ ...INITIAL_LOOT_FILTER_STATE, step: { kind: 'confirm' } }, text);
    expect(s.existing).toMatchObject({ state: 'merged', text: expect.stringContaining('낮은 골드') });
    expect(parseLootFilter(choose(s, 'yes').copy!)?.rules[0]?.goldFilterValue).toBe(3000);
    expect(show(INITIAL_LOOT_FILTER_STATE, '아무 글').existing.state).toBe('invalid');
  });
});
