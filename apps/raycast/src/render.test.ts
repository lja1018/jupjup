import { describe, expect, it } from 'vitest';
import type { TypeNote } from '@jupjup/core';
import { appraiseScreen, fcrScreen } from '@jupjup/ui-core';
import { userRules } from '../../../packages/core/src/rules/load-rules.test-helper';
import notes from '../../../packages/rules/notes.json';
import { catalog } from './data';
import { emptyMarkdown, fcrMarkdown, itemMarkdown } from './render';

const group = (query: string) => appraiseScreen(catalog, { query, rules: userRules, notes: notes as TypeNote[], mode: 'ko' }).groups.find((g) => g.kind === 'item')!;

describe('raycast markdown', () => {
  it('매직 모너크: 용도 → 참고 list', () => {
    const g = group('매직 모너크');
    const md = itemMarkdown(g, g.items[0]!);
    expect(md).toContain('**참고**\n- 4소켓 가능 베이스는 모너크(아이템 레벨 77+)·이지스·워드뿐');
    expect(md).not.toContain('**필수'); // 옵션 태그 줄은 메타데이터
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
  it('무작위 옵션: "다음 중 하나" 아래 하위 목록, 변동 수치 강조도 그대로', () => {
    const g = group('오팔맥');
    const md = g.empty ? emptyMarkdown(g) : itemMarkdown(g, g.items[0]!);
    expect(md).toContain('- **다음 중 하나**\n  - 피해 **`+20~40%`** 증가\n  - 마법 기술 피해 **`+3~5%`**\n  - 화염 기술 피해 **`+3~5%`**');
  });
  it('empty group explains no rule hit', () => {
    expect(emptyMarkdown(group('레어 모너크'))).toMatch(/사용하는 것 없음 \(확정\)[\s\S]*레어 일반 방패는 사용하는 것 없음/);
  });
  it('크래프트 조합법: 고정 옵션만 마크다운 (재료는 메타데이터), 확인 전 참고', () => {
    const g = appraiseScreen(catalog, { query: '블러드 무기', rules: userRules, notes: [], mode: 'ko' }).groups[0]!;
    const md = itemMarkdown(g, g.items[0]!);
    expect(md).toMatch(/^\*\*고정 옵션\*\*\n- /);
    expect(md).toContain('**참고**');
    expect(md).not.toContain('최상급 루비');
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
