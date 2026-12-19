import { Action, ActionPanel, Alert, confirmAlert, Icon, Keyboard, List, LocalStorage, showToast, Toast } from '@raycast/api';
import { createSearchHistoryStore } from '@jupjup/core';
import { favoriteNotice, HISTORY_TEXT as T, type FavoriteToggle, type HistorySection } from '@jupjup/ui-core';
import type { ViewProps } from './menu';

const STATE_KEY = 'search.history';

/** 최근 검색·즐겨찾기 (로직은 core, 여기는 저장과 그리기만) */
export const historyStore = createSearchHistoryStore({
  load: () => LocalStorage.getItem<string>(STATE_KEY),
  save: (text) => LocalStorage.setItem(STATE_KEY, text),
});

async function toggle(query: string) {
  const { ok, title, message } = favoriteNotice(query, await historyStore.toggleFavorite(query));
  await showToast({ style: ok ? Toast.Style.Success : Toast.Style.Failure, title, message });
}

async function clearRecent() {
  const { title, message, confirm } = T.clearConfirm;
  if (await confirmAlert({ title, message, icon: Icon.Trash, primaryAction: { title: confirm, style: Alert.ActionStyle.Destructive } })) historyStore.clearRecent();
}

/** 즐겨찾기에 넣기·빼기 (⌘⇧P, Windows 는 Raycast 공통 고정 단축키) */
export function FavoriteAction({ query, favorite, label }: FavoriteToggle) {
  return <Action title={label} icon={favorite ? Icon.StarDisabled : Icon.Star} shortcut={Keyboard.Shortcut.Common.Pin} onAction={() => toggle(query)} />;
}

/** 빈 검색 화면의 목록. Enter = 그 검색어로 찾기 */
export function historyList(sections: HistorySection[], pick: (query: string) => void, menuActions: ViewProps['menuActions']) {
  return sections.map((s) => (
    <List.Section key={s.key} title={s.title}>
      {s.items.map((x) => (
        <List.Item
          key={`${s.key}:${x.query}`}
          icon={x.toggle.favorite ? Icon.Star : Icon.Clock}
          title={x.action.label}
          actions={
            <ActionPanel>
              <Action title={T.search} icon={Icon.MagnifyingGlass} onAction={() => pick(x.action.payload)} />
              <FavoriteAction {...x.toggle} />
              {s.key === 'recent' && <Action title={T.removeRecent} icon={Icon.XMarkCircle} shortcut={Keyboard.Shortcut.Common.Remove} onAction={() => historyStore.removeRecent(x.query)} />}
              {s.key === 'recent' && <Action title={T.clearRecent} icon={Icon.Trash} style={Action.Style.Destructive} shortcut={Keyboard.Shortcut.Common.RemoveAll} onAction={clearRecent} />}
              {menuActions}
            </ActionPanel>
          }
        />
      ))}
    </List.Section>
  ));
}
