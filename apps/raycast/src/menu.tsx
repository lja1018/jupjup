import { Action, Icon, List } from '@raycast/api';
import type { DisplayMode } from '@jupjup/core';
import { languageSwitch, LOOT_FILTER_TEXT } from '@jupjup/ui-core';

/** 명령 하나("줍줍") 안의 기능 전환 — 검색창 옆 드롭다운 */
export type MenuValue = 'appraise' | 'loot-filter';

export interface ViewProps {
  repoPath: string;
  mode: DisplayMode;
  dropdown: React.ReactElement<List.Dropdown.Props>;
  /** 언어 전환 동작 (⌘L) — 각 줄의 ActionPanel 에 넣는다 */
  languageAction: React.ReactElement<Action.Props>;
}

/**
 * 반대 언어로 전환. Raycast 는 키·버튼을 떼는 순간을 알려 주지 않아 "누르고 있는 동안"을 만들 수 없으므로 누를 때마다 바뀐다.
 * 저장하지 않는다 — 명령을 다시 열면 설정의 기본 언어
 */
export function LanguageAction({ mode, onSwitch }: { mode: DisplayMode; onSwitch: () => void }) {
  return <Action title={languageSwitch(mode).toggle} icon={Icon.Globe} shortcut={{ modifiers: ['cmd'], key: 'l' }} onAction={onSwitch} />;
}

export function MenuDropdown({ value, onChange }: { value: MenuValue; onChange: (value: MenuValue) => void }) {
  return (
    <List.Dropdown tooltip="메뉴" value={value} onChange={(x) => onChange(x as MenuValue)}>
      <List.Dropdown.Item title="아이템 감정" value="appraise" />
      <List.Dropdown.Item title={LOOT_FILTER_TEXT.title} value="loot-filter" />
    </List.Dropdown>
  );
}
