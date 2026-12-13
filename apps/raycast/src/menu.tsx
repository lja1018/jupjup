import { List } from '@raycast/api';
import type { DisplayMode } from '@jupjup/core';
import { FCR_TEXT, GAMBLE_TEXT, LOOT_FILTER_TEXT } from '@jupjup/ui-core';

/** 명령 하나("줍줍") 안의 기능 전환 — 검색창 옆 드롭다운 */
export type MenuValue = 'appraise' | 'loot-filter' | 'gamble' | 'fcr';

export interface ViewProps {
  repoPath: string;
  mode: DisplayMode;
  dropdown: React.ReactElement<List.Dropdown.Props>;
}

export function MenuDropdown({ value, onChange }: { value: MenuValue; onChange: (value: MenuValue) => void }) {
  return (
    <List.Dropdown tooltip="메뉴" value={value} onChange={(x) => onChange(x as MenuValue)}>
      <List.Dropdown.Item title="아이템 감정" value="appraise" />
      <List.Dropdown.Item title={LOOT_FILTER_TEXT.title} value="loot-filter" />
      <List.Dropdown.Item title={GAMBLE_TEXT.title} value="gamble" />
      <List.Dropdown.Item title={FCR_TEXT.title} value="fcr" />
    </List.Dropdown>
  );
}
