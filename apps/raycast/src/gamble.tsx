import { List } from '@raycast/api';
import { GAMBLE_TEXT as T, gambleScreen } from '@jupjup/ui-core';
import { useMemo } from 'react';
import { catalog } from './data';
import type { ViewProps } from './menu';
import { gambleMarkdown } from './render';

/** 도박 정보 (내용은 모두 ui-core gambleScreen). 목록이 짧아 검색은 Raycast 기본 필터 */
export function Gamble({ mode, dropdown }: Pick<ViewProps, 'mode' | 'dropdown'>) {
  const screen = useMemo(() => gambleScreen(catalog, mode), [mode]);
  return (
    <List key="gamble" filtering isShowingDetail navigationTitle={T.title} searchBarPlaceholder={T.placeholder} searchBarAccessory={dropdown}>
      {screen.items.map((x) => (
        <List.Item key={x.key} title={x.title} {...(x.note ? { subtitle: x.note } : {})} keywords={x.keywords} detail={<List.Item.Detail markdown={gambleMarkdown(screen, x)} />} />
      ))}
    </List>
  );
}
