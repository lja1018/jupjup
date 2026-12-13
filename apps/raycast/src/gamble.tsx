import { ActionPanel, List } from '@raycast/api';
import { GAMBLE_TEXT as T, gambleScreen, type GambleItem } from '@jupjup/ui-core';
import { useMemo } from 'react';
import { catalog } from './data';
import type { ViewProps } from './menu';

/** 상세 = 아이템 설명. 본문(markdown) 없이 메타데이터만 넣어야 패널 전체를 쓴다 */
function itemDetail(x: GambleItem) {
  return (
    <List.Item.Detail
      metadata={
        <List.Item.Detail.Metadata>
          {x.info.flatMap((r) => [r, ...(r.children ?? [])]).map((r) => (
            <List.Item.Detail.Metadata.Label key={r.text} title={r.text} {...(r.value ? { text: r.value } : {})} />
          ))}
        </List.Item.Detail.Metadata>
      }
    />
  );
}

/** 도박 정보 (내용은 모두 ui-core gambleScreen). 목록이 짧아 검색은 Raycast 기본 필터. 등급 확률은 창 맨 아래 제목 줄에 고정 */
export function Gamble({ mode, dropdown, menuActions }: ViewProps) {
  const screen = useMemo(() => gambleScreen(catalog, mode), [mode]);
  return (
    <List key="gamble" filtering isShowingDetail navigationTitle={screen.qualityLine} searchBarPlaceholder={T.placeholder} searchBarAccessory={dropdown}>
      <List.EmptyView title="검색 결과 없음" actions={<ActionPanel>{menuActions}</ActionPanel>} />
      {screen.items.map((x) => (
        <List.Item key={x.key} title={x.title} {...(x.note ? { subtitle: x.note } : {})} keywords={x.keywords} detail={itemDetail(x)} actions={<ActionPanel>{menuActions}</ActionPanel>} />
      ))}
    </List>
  );
}
