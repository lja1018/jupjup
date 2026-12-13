import { Icon, List } from '@raycast/api';
import { GAMBLE_TEXT as T, gambleScreen, QUALITY_COLOR, type GambleItem, type GambleScreen } from '@jupjup/ui-core';
import { useMemo, useState } from 'react';
import { catalog } from './data';
import type { ViewProps } from './menu';

const { Label, Separator, TagList } = List.Item.Detail.Metadata;

/** 상세: 나올 수 있는 단계 ─ 결과 ilvl ─ 등급 확률 (공통 정보도 항목마다 함께 보인다) */
function metadata(screen: GambleScreen, x: GambleItem) {
  return (
    <List.Item.Detail.Metadata>
      {x.results.length === 0 && <Label title={x.title} text={T.noTier} />}
      {x.results.map((r) => (
        <Label key={r.tier} title={`${r.tierLabel} · ${r.name} (qlvl ${r.baseLevel})`} text={r.chance} />
      ))}
      {screen.info.flatMap((s) => [
        <Separator key={`${s.key}-sep`} />,
        <Label key={s.key} title={s.title} />,
        ...s.rows.map((r) => {
          const color = r.tone && QUALITY_COLOR[r.tone.replace('quality.', '')];
          const value = `${r.value ?? ''}${r.aside ? ` (${r.aside})` : ''}`;
          return color ? (
            <TagList key={`${s.key}-${r.text}`} title={r.text}>
              <TagList.Item text={value} color={color} />
            </TagList>
          ) : (
            <Label key={`${s.key}-${r.text}`} title={r.text} text={value} />
          );
        }),
      ])}
    </List.Item.Detail.Metadata>
  );
}

/** 도박 정보 (내용은 모두 ui-core gambleScreen). 검색창 하나로 캐릭터 레벨·이름을 같이 받는다 */
export function Gamble({ mode, dropdown }: Pick<ViewProps, 'mode' | 'dropdown'>) {
  const [text, setText] = useState('');
  const screen = useMemo(() => gambleScreen(catalog, { query: text, mode }), [text, mode]);
  return (
    <List key="gamble" filtering={false} onSearchTextChange={setText} isShowingDetail={!screen.empty} navigationTitle={`${T.title} ${screen.count}`} searchBarPlaceholder={T.placeholder} searchBarAccessory={dropdown}>
      {screen.empty && <List.EmptyView icon={Icon.MagnifyingGlass} title={screen.empty.title} {...(screen.empty.description ? { description: screen.empty.description } : {})} />}
      {screen.groups.map((g) => (
        <List.Section key={g.key} title={g.title}>
          {g.items.map((x) => (
            <List.Item key={x.key} title={x.title} detail={<List.Item.Detail markdown={screen.caution} metadata={metadata(screen, x)} />} />
          ))}
        </List.Section>
      ))}
    </List>
  );
}
