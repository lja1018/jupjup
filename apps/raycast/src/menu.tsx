import { Action, ActionPanel, Icon, List } from '@raycast/api';
import type { DisplayMode } from '@jupjup/core';
import { DEFENSE_TEXT, DROP_TEXT, FCR_TEXT, GAMBLE_TEXT, GAME_FILES_TEXT, languageSwitch, LOOT_FILTER_TEXT } from '@jupjup/ui-core';

/** 명령 하나("줍줍") 안의 기능 전환 — 검색창 옆 드롭다운 또는 단축키. 순서 = 단축키 번호 (⌘1~, Windows Ctrl+1~) */
const MENUS = [
  { value: 'appraise', title: '아이템 감정', key: '1' },
  { value: 'loot-filter', title: LOOT_FILTER_TEXT.title, key: '2' },
  { value: 'gamble', title: GAMBLE_TEXT.title, key: '3' },
  { value: 'fcr', title: FCR_TEXT.title, key: '4' },
  { value: 'defense', title: DEFENSE_TEXT.title, key: '5' },
  { value: 'drop', title: DROP_TEXT.title, key: '6' },
  { value: 'game-files', title: GAME_FILES_TEXT.title, key: '7' },
] as const;
export type MenuValue = (typeof MENUS)[number]['value'];

export interface ViewProps {
  mode: DisplayMode;
  dropdown: React.ReactElement<List.Dropdown.Props>;
  /** 메뉴·언어 전환 단축키. Raycast 단축키는 선택된 항목의 ActionPanel 에만 걸려서 모든 항목·빈 화면의 패널 끝에 넣는다 */
  menuActions: React.ReactElement;
}

interface MenuProps {
  value: MenuValue;
  onChange: (value: MenuValue) => void;
}

export function MenuDropdown({ value, onChange }: MenuProps) {
  return (
    <List.Dropdown tooltip="메뉴" value={value} onChange={(x) => onChange(x as MenuValue)}>
      {MENUS.map((m) => (
        <List.Dropdown.Item key={m.value} title={m.title} value={m.value} />
      ))}
    </List.Dropdown>
  );
}

/** 지금 메뉴를 맨 앞에 둔다: 다른 동작이 없는 항목에서 Enter(첫 동작)를 눌러도 화면이 바뀌지 않게 */
export function MenuActions({ value, onChange }: MenuProps) {
  return (
    <ActionPanel.Section title="메뉴">
      {[...MENUS].sort((a, b) => Number(b.value === value) - Number(a.value === value)).map((m) => (
        <Action
          key={m.value}
          title={m.title}
          icon={m.value === value ? Icon.CheckCircle : Icon.Circle}
          shortcut={{ macOS: { modifiers: ['cmd'], key: m.key }, Windows: { modifiers: ['ctrl'], key: m.key } }}
          onAction={() => onChange(m.value)}
        />
      ))}
    </ActionPanel.Section>
  );
}

/**
 * 반대 언어로 전환 (⌘L). Raycast 는 키·버튼을 떼는 순간을 알려 주지 않아 "누르고 있는 동안"을 만들 수 없으므로 누를 때마다 바뀐다.
 * 저장하지 않는다 — 명령을 다시 열면 설정의 기본 언어
 */
export function LanguageAction({ mode, onSwitch }: { mode: DisplayMode; onSwitch: () => void }) {
  return (
    <Action
      title={languageSwitch(mode).toggle}
      icon={Icon.Globe}
      shortcut={{ macOS: { modifiers: ['cmd'], key: 'l' }, Windows: { modifiers: ['ctrl'], key: 'l' } }}
      onAction={onSwitch}
    />
  );
}
