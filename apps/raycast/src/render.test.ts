import { describe, expect, it } from 'vitest';
import type { TypeNote } from '@jupjup/core';
import { appraiseScreen, gambleScreen } from '@jupjup/ui-core';
import { userRules } from '../../../packages/core/src/rules/load-rules.test-helper';
import notes from '../../../packages/rules/notes.json';
import { catalog } from './data';
import { emptyMarkdown, gambleMarkdown, itemMarkdown } from './render';

const group = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.find((g) => g.kind === 'item')!;

describe('raycast markdown', () => {
  it('매직 모너크: 용도 → 참고 list', () => {
    const g = group('매직 모너크');
    const md = itemMarkdown(g, g.items[0]!);
    expect(md).toContain('**참고**\n- 4소켓 가능 베이스는 모너크(아이템 레벨 77+)·이지스·워드뿐');
    expect(md).not.toContain('**필수'); // 옵션 태그 줄은 메타데이터
  });
  it('세트 장갑: names the matching set item', () => {
    const g = group('세트 헤비 브레이서');
    expect(itemMarkdown(g, g.items[0]!)).toContain('**해당 아이템** 트래그울의 발톱');
  });
  it('세트 이름으로 찾으면 세트·고정 옵션이 상세 끝에', () => {
    const g = group('트랑장');
    expect(itemMarkdown(g, g.items[0]!)).toMatch(/\*\*세트\*\* .+\n\n\*\*고정 옵션\*\* \(요구 레벨 \d+\)\n- /);
  });
  it('고정 옵션: 변동 수치는 진하게 + 인라인 코드 (마크다운은 색 지정 불가), 코드 안 "~" 는 이스케이프 안 함', () => {
    const g = group('전쟁 여행자');
    const md = g.empty ? emptyMarkdown(g) : itemMarkdown(g, g.items[0]!);
    expect(md).toContain('- 방어력 **`+150~190%`** 증가');
    expect(md).toContain('- 힘 +10\n');
  });
  it('empty group explains no rule hit', () => {
    expect(emptyMarkdown(group('레어 모너크'))).toMatch(/사용하는 것 없음 \(확정\)[\s\S]*레어 일반 방패는 사용하는 것 없음/);
  });
  it('runeword: 옵션 → 뼈대, "~" escaped', () => {
    const rw = appraiseScreen(catalog, { query: '죽숨', rules: userRules, notes: [], mode: 'ko' }).groups[0]!;
    const md = itemMarkdown(rw, rw.items[0]!);
    expect(md).toMatch(/^\*\*옵션\*\*\n- /);
    expect(md).toContain('\n\n**뼈대**\n- ');
    expect(md).toContain('- **콜로서스 블레이드 · 노멀** — 에테 + 6소켓 (죽숨)');
    expect(md.replace(/`[^`]*`/g, '')).not.toMatch(/[^\\]~/); // 코드 조각 밖만
  });
});

describe('도박 markdown', () => {
  const screen = gambleScreen(catalog, 'ko');
  const of = (key: string) => gambleMarkdown(screen, screen.items.find((x) => x.key === key)!);
  it('쓰지 않는 벨트는 취소선 + 이유, 나머지는 진하게', () => {
    expect(of('mbl')).toContain('- 최고 숨렙: **힘 30 (71)**\n  - 벨트: ~~80레벨 이상~~ +8칸이라 사용 X\n  - 메쉬 벨트: **88레벨 이상 (+12칸)**');
  });
  it('설명 아래 등급 확률, 설명이 없으면 확률만', () => {
    expect(of('mbl')).toContain('| 유니크 | **0.05%** | 2,000번에 1번 |');
    expect(gambleMarkdown(screen, { key: 'x', title: 'x', info: [], keywords: [] })).toMatch(/^\*\*등급 확률\*\*/);
  });
});
