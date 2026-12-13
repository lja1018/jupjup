import { Action, ActionPanel, List } from '@raycast/api';
import { FCR_TEXT as T, fcrScreen } from '@jupjup/ui-core';
import type { ViewProps } from './menu';
import { fcrMarkdown } from './render';

/** 광패(직업별 필요 패캐) 정보. 설명은 줄에서 잘리므로 상세 패널에 그린다 */
export function Fcr({ mode, dropdown }: ViewProps) {
  const screen = fcrScreen(mode);
  return (
    <List isShowingDetail searchBarPlaceholder={`${T.classHeader} 검색`} searchBarAccessory={dropdown}>
      <List.Section title={screen.title}>
        {screen.rows.map((r) => (
          <List.Item
            key={r.key}
            title={r.title}
            keywords={r.keywords}
            accessories={[{ text: r.value }]}
            detail={<List.Item.Detail markdown={fcrMarkdown(screen, r)} />}
            actions={
              <ActionPanel>
                <Action.CopyToClipboard title="복사" content={[`${r.title} ${r.value}`, r.note].filter(Boolean).join('\n')} />
              </ActionPanel>
            }
          />
        ))}
      </List.Section>
    </List>
  );
}
