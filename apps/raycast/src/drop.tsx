import { Action, ActionPanel, Clipboard, Color, Icon, List, showToast, Toast } from '@raycast/api';
import { copyNotice, DROP_TEXT as T, dropScreen, INITIAL_DROP_STATE, rollState, type DropItem, type DropState, type Tone } from '@jupjup/ui-core';
import { useCallback, useMemo, useState } from 'react';
import { useCommitHangul } from './commit-hangul';
import { catalog } from './data';
import type { ViewProps } from './menu';

const COLOR: Partial<Record<Tone, Color>> = { 'quality.unique': Color.Yellow, 'quality.set': Color.Green, rune: Color.Orange, name: Color.Purple };
const newSeed = () => Math.floor(Math.random() * 2 ** 32);

async function copyName(text: string) {
  await Clipboard.copy(text);
  await showToast({ style: Toast.Style.Success, ...copyNotice(text) });
}

/** 드롭 시뮬레이터 (흐름·문구는 모두 ui-core dropScreen). 검색창 = 입력 칸: 몬스터 → 매찬 → 아이템 검색 */
export function Drop({ mode, dropdown, menuActions }: ViewProps) {
  const [state, setState] = useState<DropState>(INITIAL_DROP_STATE);
  const screen = useMemo(() => dropScreen(catalog, state, mode), [state, mode]);
  const { back } = screen;
  const setInput = useCallback((input: string) => setState((s) => ({ ...s, input })), []);
  const { searchProps: search } = useCommitHangul(state.input, setInput, { ready: screen.groups.length > 0 });
  const roll = (kills: number) => setState((s) => rollState(s, kills, newSeed()));
  const result = state.step === 'result';

  const panel = (first?: React.ReactElement) => (
    <ActionPanel>
      {first}
      {result && <Action title={`다시 ${T.roll}`} icon={Icon.Repeat} shortcut={{ macOS: { modifiers: ['cmd'], key: 'r' }, Windows: { modifiers: ['ctrl'], key: 'r' } }} onAction={() => roll(state.kills)} />}
      {back && <Action title={back.title} icon={Icon.ArrowLeft} shortcut={{ modifiers: ['cmd'], key: 'arrowLeft' }} onAction={() => setState(back.next)} />}
      {menuActions}
    </ActionPanel>
  );
  const itemActions = ({ next, copy }: DropItem) =>
    panel(next ? <Action title={T.pick} icon={Icon.ArrowRight} onAction={() => setState(next)} /> : copy ? <Action title={T.copyName} icon={Icon.CopyClipboard} onAction={() => copyName(copy)} /> : undefined);

  const rolls = screen.rolls.length > 0 && !(result && state.input) && (
    <List.Section title={`${result ? `다시 ${T.roll}` : T.roll} — ${screen.title}`} {...(screen.summary ? { subtitle: screen.summary } : {})}>
      {screen.rolls.map((r) => (
        <List.Item key={`roll-${r.kills}`} icon={{ source: Icon.Repeat, tintColor: Color.Orange }} title={r.title} actions={panel(<Action title={T.roll} icon={Icon.Repeat} onAction={() => roll(r.kills)} />)} />
      ))}
    </List.Section>
  );

  return (
    // key: 단계가 바뀌면 검색창·선택 위치를 처음으로
    <List key={screen.key} filtering={false} navigationTitle={[screen.title, screen.summary].filter(Boolean).join(' — ')} searchBarPlaceholder={screen.input.placeholder} searchBarAccessory={dropdown} {...search}>
      {screen.empty && <List.EmptyView icon={Icon.MagnifyingGlass} title={screen.empty.title} {...(screen.empty.description ? { description: screen.empty.description } : {})} actions={panel()} />}
      {screen.error && (
        <List.Section title={screen.title}>
          <List.Item icon={{ source: Icon.Warning, tintColor: Color.Red }} title={screen.error} actions={panel()} />
        </List.Section>
      )}
      {!result && rolls}
      {screen.groups.map((g) => (
        <List.Section key={g.key} title={g.title} {...(result && g.key === 'got' && screen.summary ? { subtitle: screen.summary } : {})}>
          {g.items.map((x) => (
            <List.Item
              key={x.key}
              icon={{ source: x.next ? Icon.Person : x.count ? Icon.CircleFilled : Icon.Circle, tintColor: COLOR[x.next ? 'plain' : x.tone] ?? Color.SecondaryText }}
              title={x.title}
              {...(x.subtitle ? { subtitle: x.subtitle } : {})}
              accessories={[...(x.count ? [{ tag: { value: x.count, color: Color.Orange } }] : []), ...(x.odds ? [{ text: x.odds }] : [])]}
              actions={itemActions(x)}
            />
          ))}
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
      {result && rolls}
    </List>
  );
}
