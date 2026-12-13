import { List } from '@raycast/api';
import { GAMBLE_TEXT as T, gambleScreen, QUALITY_COLOR, type GambleScreen } from '@jupjup/ui-core';
import { useMemo } from 'react';
import { catalog } from './data';
import type { ViewProps } from './menu';

const { Label, TagList } = List.Item.Detail.Metadata;

/** 상세 = 등급 확률. 본문(markdown) 없이 메타데이터만 넣어야 패널 전체를 쓴다 */
function qualityDetail(screen: GambleScreen) {
  return (
    <List.Item.Detail
      metadata={
        <List.Item.Detail.Metadata>
          <Label title={T.quality} />
          {screen.quality.map((r) => (
            <TagList key={r.text} title={r.text}>
              <TagList.Item text={`${r.value}${r.aside ? ` (${r.aside})` : ''}`} color={QUALITY_COLOR[r.tone!.slice('quality.'.length)]!} />
            </TagList>
          ))}
        </List.Item.Detail.Metadata>
      }
    />
  );
}

/** 도박 정보 (내용은 모두 ui-core gambleScreen). 목록이 짧아 검색은 Raycast 기본 필터 */
export function Gamble({ mode, dropdown }: Pick<ViewProps, 'mode' | 'dropdown'>) {
  const screen = useMemo(() => gambleScreen(catalog, mode), [mode]);
  const detail = qualityDetail(screen);
  return (
    <List key="gamble" filtering isShowingDetail navigationTitle={T.title} searchBarPlaceholder={T.placeholder} searchBarAccessory={dropdown}>
      {screen.items.map((x) => (
        <List.Item key={x.key} title={x.title} {...(x.note ? { subtitle: x.note } : {})} keywords={x.keywords} detail={detail} />
      ))}
    </List>
  );
}
