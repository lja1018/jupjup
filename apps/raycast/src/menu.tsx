import { List } from '@raycast/api';
import { LOOT_FILTER_GROUPS, type DisplayMode, type LootFilterGroupId } from '@jupjup/core';
import { LOOT_FILTER_TEXT } from '@jupjup/ui-core';

/** 검색창 옆 드롭다운은 화면에 하나뿐이라 기능 전환과 전리품 필터의 등급 선택을 한 메뉴에 둔다 */
export type MenuValue = 'appraise' | LootFilterGroupId;

export interface ViewProps {
  repoPath: string;
  mode: DisplayMode;
  dropdown: React.ReactElement<List.Dropdown.Props>;
}

export function MenuDropdown({ value, onChange }: { value: MenuValue; onChange: (value: MenuValue) => void }) {
  return (
    <List.Dropdown tooltip="메뉴" value={value} onChange={(x) => onChange(x as MenuValue)}>
      <List.Dropdown.Item title="아이템 감정" value="appraise" />
      <List.Dropdown.Section title={LOOT_FILTER_TEXT.title}>
        {LOOT_FILTER_GROUPS.map((g) => (
          <List.Dropdown.Item key={g.id} title={`${LOOT_FILTER_TEXT.title} · ${g.label}`} value={g.id} />
        ))}
      </List.Dropdown.Section>
    </List.Dropdown>
  );
}
