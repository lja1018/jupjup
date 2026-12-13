import { Action, ActionPanel, Detail, Icon, List } from '@raycast/api';
import { FCR_TEXT as T, fcrScreen } from '@jupjup/ui-core';
import { useState } from 'react';
import type { ViewProps } from './menu';
import { fcrMarkdown } from './render';

/** 광패(직업별 필요 패캐) 정보. 한 줄에 직업 · 설명 · 수치, 줄이 잘리면 Enter 로 전문. 검색은 Raycast 기본 필터 대신 ui-core 가 거른다 */
export function Fcr({ mode, dropdown, menuActions }: ViewProps) {
  const [text, setText] = useState('');
  const screen = fcrScreen(mode, text);
  return (
    <List filtering={false} onSearchTextChange={setText} searchBarPlaceholder={`${T.classHeader} 검색`} searchBarAccessory={dropdown}>
      <List.EmptyView icon={Icon.MagnifyingGlass} title={T.noMatch} actions={<ActionPanel>{menuActions}</ActionPanel>} />
      <List.Section title={screen.title} subtitle={screen.description}>
        {screen.rows.map((r) => (
          <List.Item
            key={r.key}
            title={{ value: r.title, tooltip: r.fullName ?? r.title }}
            {...(r.note ? { subtitle: { value: r.note, tooltip: r.note } } : {})}
            accessories={[{ text: r.value }]}
            actions={
              <ActionPanel>
                <Action.Push title="자세히 보기" icon={Icon.Sidebar} target={<Detail navigationTitle={`${r.title} ${r.value}`} markdown={fcrMarkdown(screen, r)} />} />
                <Action.CopyToClipboard title="복사" content={[`${r.title} ${r.value}`, r.note].filter(Boolean).join('\n')} />
                {menuActions}
              </ActionPanel>
            }
          />
        ))}
      </List.Section>
    </List>
  );
}
