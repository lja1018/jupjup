import { Action, ActionPanel, Clipboard, Color, Icon, List, showToast, Toast } from '@raycast/api';
import { copyNotice, DEFENSE_TEXT as T, defenseScreen, INITIAL_DEFENSE_STATE, type DefenseItem, type DefenseState, type Row } from '@jupjup/ui-core';
import { useCallback, useMemo, useState } from 'react';
import { useCommitHangul } from './commit-hangul';
import { catalog } from './data';
import type { ViewProps } from './menu';

const rowText = (r: Row) => [r.value, r.aside && `(${r.aside})`].filter(Boolean).join(' ');

async function copyName(text: string) {
  await Clipboard.copy(text);
  await showToast({ style: Toast.Style.Success, ...copyNotice(text) });
}

/** 방어력 계산기 (흐름·문구는 모두 ui-core defenseScreen). 검색창 = 입력 칸: 검색 → 베이스 검색 → 베이스 방어력 */
export function Defense({ mode, dropdown, menuActions }: ViewProps) {
  const [state, setState] = useState<DefenseState>(INITIAL_DEFENSE_STATE);
  const screen = useMemo(() => defenseScreen(catalog, state, mode), [state, mode]);
  const { back } = screen;
  const setInput = useCallback((input: string) => setState((s) => ({ ...s, input })), []);
  const { searchProps: search } = useCommitHangul(state.input, setInput, { ready: screen.groups.length > 0 });

  const panel = (first?: React.ReactElement) => (
    <ActionPanel>
      {first}
      {back && <Action title={back.title} icon={Icon.ArrowLeft} shortcut={{ modifiers: ['cmd'], key: 'arrowLeft' }} onAction={() => setState(back.next)} />}
      {menuActions}
    </ActionPanel>
  );
  const itemActions = (x: DefenseItem) => {
    const { next } = x;
    return panel(
      <>
        {next && <Action title={next.step === 'calc' ? T.calculate : T.pickBase} icon={Icon.ArrowRight} onAction={() => setState(next)} />}
        <Action title={T.copyName} icon={Icon.CopyClipboard} onAction={() => copyName(x.copy)} />
      </>,
    );
  };
  /** 세트·유니크: 경우별 방어력. 이름 태그는 누르면 복사 */
  const detail = (x: DefenseItem) => (
    <List.Item.Detail
      metadata={
        <List.Item.Detail.Metadata>
          <List.Item.Detail.Metadata.TagList title={x.subtitle ?? ''}>
            <List.Item.Detail.Metadata.TagList.Item text={x.title} onAction={() => copyName(x.copy)} />
          </List.Item.Detail.Metadata.TagList>
          {x.rows.map((r) => (
            <List.Item.Detail.Metadata.Label key={r.text} title={r.text} text={rowText(r)} />
          ))}
        </List.Item.Detail.Metadata>
      }
    />
  );

  const calc = state.step === 'calc';
  const showDetail = !calc && screen.groups.some((g) => g.items.some((x) => x.rows.length > 0));

  return (
    // key: 단계가 바뀌면 검색창·선택 위치를 처음으로
    <List
      key={screen.key}
      filtering={false}
      isShowingDetail={showDetail}
      navigationTitle={screen.title}
      searchBarPlaceholder={screen.input.placeholder}
      searchBarAccessory={dropdown}
      {...search}
    >
      {screen.empty && <List.EmptyView icon={Icon.Shield} title={screen.empty.title} {...(screen.empty.description ? { description: screen.empty.description } : {})} actions={panel()} />}
      {screen.error && (
        <List.Section title={screen.title}>
          <List.Item icon={{ source: Icon.Warning, tintColor: Color.Red }} title={screen.error} actions={panel()} />
        </List.Section>
      )}
      {screen.groups.map((g) => (
        <List.Section key={g.key} title={calc ? screen.title : g.title}>
          {g.items.flatMap((x) => [
            <List.Item
              key={x.key}
              icon={calc ? { source: Icon.Shield, tintColor: Color.Orange } : x.next?.step === 'base' ? Icon.Hashtag : Icon.Shield}
              title={x.title}
              {...(x.subtitle ? { subtitle: x.subtitle } : {})}
              {...(x.value ? { accessories: [calc ? { tag: { value: x.value, color: Color.Orange } } : { text: x.value }] } : {})}
              {...(showDetail ? { detail: detail(x) } : {})}
              actions={itemActions(x)}
            />,
            // 계산 내역은 결과 아래 줄로
            ...(calc ? x.rows.map((r) => <List.Item key={r.text} title={r.text} {...(r.aside ? { subtitle: r.aside } : {})} accessories={[{ text: r.value ?? '' }]} actions={panel()} />) : []),
          ])}
        </List.Section>
      ))}
      {screen.choices.map((c) => (
        <List.Section key={c.id} title={c.title}>
          {c.options.map((o) => (
            <List.Item
              key={`${c.id}-${o.id}`}
              icon={o.selected ? { source: Icon.CheckCircle, tintColor: Color.Green } : Icon.Circle}
              title={o.title}
              actions={panel(<Action title={o.title} onAction={() => setState(o.next)} />)}
            />
          ))}
        </List.Section>
      ))}
    </List>
  );
}
