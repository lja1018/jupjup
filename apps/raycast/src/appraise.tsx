import { Action, ActionPanel, Clipboard, Detail, showToast, Toast, getPreferenceValues, Icon, Keyboard, List, openExtensionPreferences } from '@raycast/api';
import { isBlankQuery, RECORD_IDLE_MS, type DisplayMode } from '@jupjup/core';
import { appraiseScreen, copyNotice, favoriteToggle, hasAffixNames, historySections, languageSwitch, parseDisplayMode, parseNarrowBy, parseTraderieFilter, type Action as LayoutAction, type Card, type ResultGroup, type ResultItem, versionText } from '@jupjup/ui-core';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { version } from '../../../package.json';
import { REPO_PATH } from './build.generated';
import { cardMarkdown, COMPARE_HINT, CopyNames } from './card';
import { useCommitHangul } from './commit-hangul';
import { catalog } from './data';
import { Defense } from './defense';
import { Drop } from './drop';
import { Fcr } from './fcr';
import { Gamble } from './gamble';
import { FavoriteAction, historyList, historyStore } from './history';
import { LootFilter } from './loot-filter';
import { LanguageAction, MenuActions, MenuDropdown, type MenuValue, type ViewProps } from './menu';
import type { Loaded } from './render';
import { loadNotes, ruleStore } from './rule-store';
import { UpdateActions, useUpdate } from './update';

/** 감정 화면 제목과 모든 화면의 동작 패널에 보인다 */
const VERSION = versionText(version, catalog.patch, REPO_PATH !== null);

interface Prefs {
  displayMode?: DisplayMode;
  traderieLadder?: string;
  traderieMode?: string;
  narrowBy?: string;
}

/** 결과를 실제로 썼을 때 (최근 검색에 바로 남긴다) */
type OnUse = () => void;

async function copyTag(copy: string, full: string | undefined, onUse: OnUse) {
  onUse();
  await Clipboard.copy(copy);
  await showToast({ style: Toast.Style.Success, ...copyNotice(copy, full) });
}

const isOpen = (a: LayoutAction): a is Extract<LayoutAction, { id: 'open' }> => a.id === 'open';

/** 접사 이름("보석공의") 보기: 저장하지 않는다 — 명령을 다시 열면 보임 */
interface AffixNames {
  shown: boolean;
  toggle: () => void;
}

/** @param names 카드에 접사 이름이 있을 때만 켜고 끄는 동작(⌘N)이 나온다 */
function actions(list: LayoutAction[], menuActions: ViewProps['menuActions'], onUse?: OnUse, card?: Card, names?: AffixNames) {
  const copy = list.filter((a) => a.id === 'copy');
  const open = list.filter(isOpen);
  return (
    <ActionPanel>
      {copy.map((a) => (
        <Action.CopyToClipboard key={a.label} title={a.label} content={a.payload} onCopy={onUse} />
      ))}
      {card && <CopyNames card={card} onCopy={(copy, full) => copyTag(copy, full, onUse ?? (() => {}))} />}
      {card && names && hasAffixNames(card) && (
        <Action
          title={names.shown ? '접사 이름 숨기기' : '접사 이름 보기'}
          icon={names.shown ? Icon.EyeDisabled : Icon.Eye}
          shortcut={{ macOS: { modifiers: ['cmd'], key: 'n' }, Windows: { modifiers: ['ctrl'], key: 'n' } }}
          onAction={names.toggle}
        />
      )}
      {open.map((a, i) => (
        <Action.OpenInBrowser key={a.payload} title={a.label} url={a.payload} onOpen={onUse} {...(i ? {} : { shortcut: Keyboard.Shortcut.Common.Open })} />
      ))}
      {menuActions}
    </ActionPanel>
  );
}

function resultItem(group: ResultGroup, x: ResultItem, menuActions: ViewProps['menuActions'], onUse: OnUse, names: AffixNames) {
  const tooltip = x.tooltip ?? x.title;
  const list = [...x.actions, ...group.actions];
  return (
    <List.Item
      key={x.key}
      {...(group.kind === 'runewords' ? { icon: Icon.Hashtag } : group.kind === 'runes' ? { icon: Icon.CircleFilled } : x.detail.some((s) => s.role === 'materials') ? { icon: Icon.Hammer } : {})}
      title={{ value: x.title, tooltip }}
      {...(x.subtitle ? { subtitle: { value: x.subtitle, tooltip } } : {})}
      accessories={x.accessories.map((a) => ({ text: a.text, ...(a.full ? { tooltip: a.full } : {}) }))}
      detail={x.card && <List.Item.Detail markdown={cardMarkdown(x.card, undefined, names.shown)} />}
      actions={actions(list, menuActions, onUse, x.card, names)}
    />
  );
}

/** 용도가 여럿일 때 맨 앞의 "전체 비교" */
function compareItem(group: ResultGroup, compare: NonNullable<ResultGroup['compare']>, menuActions: ViewProps['menuActions'], onUse: OnUse) {
  return (
    <List.Item
      key={`${group.key}:compare`}
      title={compare.title}
      accessories={[{ text: compare.count }]}
      detail={<List.Item.Detail markdown={cardMarkdown(compare.card, COMPARE_HINT)} />}
      actions={actions(group.actions, menuActions, onUse, compare.card)}
    />
  );
}

/** 명령 하나("줍줍") 안의 메뉴. 열면 아이템 감정, 검색창 옆 메뉴로 전리품 필터·도박·광패·방어력·드롭 전환 */
export default function Command() {
  const prefs = getPreferenceValues<Prefs>();
  const baseMode = parseDisplayMode(prefs.displayMode);
  const [switched, setSwitched] = useState(false);
  const mode = switched ? languageSwitch(baseMode).mode : baseMode;
  const update = useUpdate();
  const [menu, setMenu] = useState<MenuValue>('appraise');
  const props: ViewProps = {
    mode,
    dropdown: <MenuDropdown value={menu} onChange={setMenu} />,
    menuActions: (
      <>
        <MenuActions value={menu} onChange={setMenu} />
        <ActionPanel.Section title={VERSION}>
          <LanguageAction mode={mode} onSwitch={() => setSwitched((x) => !x)} />
          <Action title="설정 열기" icon={Icon.Gear} onAction={openExtensionPreferences} />
          {update && <UpdateActions {...update} />}
        </ActionPanel.Section>
      </>
    ),
  };
  const View = { appraise: Appraise, 'loot-filter': LootFilter, gamble: Gamble, fcr: Fcr, defense: Defense, drop: Drop }[menu];
  return <View {...props} />;
}

/** 키워드 한 줄 감정: "매직 모너크" → 모너크·매직에서 성립하는 규칙(쓸모있는 옵션)만 */
function Appraise({ mode, dropdown, menuActions }: ViewProps) {
  const [text, setText] = useState('');
  const traderie = useMemo(() => {
    const { traderieLadder: ladder, traderieMode: mode } = getPreferenceValues<Prefs>();
    return parseTraderieFilter({ ladder, mode });
  }, []);
  const narrowBy = useMemo(() => parseNarrowBy(getPreferenceValues<Prefs>().narrowBy), []);
  const [data, setData] = useState<Loaded>();
  const [error, setError] = useState<string>();
  const [affixNames, setAffixNames] = useState(true);
  const names: AffixNames = { shown: affixNames, toggle: () => setAffixNames((x) => !x) };

  useEffect(() => {
    Promise.all([ruleStore.load(), loadNotes()])
      .then(([rules, notes]) => setData({ rules, notes }))
      .catch((e: unknown) => setError(String(e instanceof Error ? e.message : e)));
  }, []);

  const screen = useMemo(() => (data ? appraiseScreen(catalog, { query: text, rules: data.rules, notes: data.notes, mode, traderie, narrowBy }) : undefined), [data, text, mode, traderie, narrowBy]);

  const suggestions = screen?.empty?.suggestions ?? [];
  const { searchProps, replaceText } = useCommitHangul(text, setText, { ready: !!screen?.groups.length || suggestions.length > 0 });

  const history = useSyncExternalStore(historyStore.subscribe, historyStore.get);
  const blank = isBlankQuery(text);
  const hasResults = !!screen?.groups.length;
  useEffect(() => {
    if (blank) return historyStore.endTyping();
    if (!hasResults) return;
    const id = setTimeout(() => historyStore.record(text, 'idle'), RECORD_IDLE_MS);
    return () => clearTimeout(id);
  }, [text, blank, hasResults]);
  const onUse = () => historyStore.record(text, 'used');
  const past = blank ? historySections(history) : [];
  const toggle = favoriteToggle(history, text, hasResults);
  // 메뉴 뒤에 둔다: 다른 동작이 없는 항목에서 Enter 를 눌러도 즐겨찾기가 바뀌지 않게
  const resultMenu = (
    <>
      {menuActions}
      {toggle && <FavoriteAction {...toggle} />}
    </>
  );

  if (error) return <Detail markdown={`# 규칙을 읽지 못했습니다\n\n\`\`\`\n${error}\n\`\`\``} actions={actions([], menuActions)} />;

  return (
    <List navigationTitle={`줍줍 — ${VERSION}`} isLoading={!data || (blank && !history)} filtering={false} throttle {...searchProps} isShowingDetail={!!screen?.groups.length} searchBarPlaceholder="매직 모너크, 레어 반지, 에테 콜블 …" searchBarAccessory={dropdown}>
      {historyList(past, replaceText, menuActions)}
      {/* 빈 화면에는 고를 줄이 없어서, 제안이 있으면 같은 안내를 묶음 제목으로 하고 제안을 줄로 */}
      {screen?.empty && suggestions.length > 0 && (
        <List.Section title={screen.empty.title} {...(screen.empty.description ? { subtitle: screen.empty.description } : {})}>
          {suggestions.map((a) => (
            <List.Item
              key={a.payload}
              icon={Icon.MagnifyingGlass}
              title={a.label}
              actions={
                <ActionPanel>
                  <Action title="이 검색어로 찾기" icon={Icon.MagnifyingGlass} onAction={() => replaceText(a.payload)} />
                  {menuActions}
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      )}
      {screen?.empty && !suggestions.length && !past.length && <List.EmptyView icon={Icon.MagnifyingGlass} title={screen.empty.title} {...(screen.empty.description ? { description: screen.empty.description } : {})} actions={actions([], resultMenu)} />}
      {/* 결과가 너무 많으면 좁히는 줄부터 (등급·종류는 설정) */}
      {screen?.narrow && (
        <List.Section title={screen.narrow.title}>
          {screen.narrow.options.map(({ action, count, card }) => (
            <List.Item
              key={`narrow:${action.payload}`}
              icon={Icon.MagnifyingGlass}
              title={action.label}
              accessories={[{ text: count }]}
              detail={<List.Item.Detail markdown={cardMarkdown(card)} />}
              actions={
                <ActionPanel>
                  <Action title="이 검색어로 찾기" icon={Icon.MagnifyingGlass} onAction={() => replaceText(action.payload)} />
                  {resultMenu}
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      )}
      {screen?.groups.map((g) => (
        <List.Section key={g.key} title={g.header.title} {...(g.header.subtitle ? { subtitle: g.header.subtitle } : {})}>
          {g.empty ? (
            <List.Item
              title={g.empty.title}
              {...(g.empty.mark ? { accessories: [{ text: g.empty.mark }] } : { icon: Icon.XMarkCircle })}
              detail={g.empty.card && <List.Item.Detail markdown={cardMarkdown(g.empty.card)} />}
              actions={actions(g.actions, resultMenu, onUse, g.empty.card)}
            />
          ) : (
            [...(g.compare ? [compareItem(g, g.compare, resultMenu, onUse)] : []), ...g.items.map((x) => resultItem(g, x, resultMenu, onUse, names))]
          )}
        </List.Section>
      ))}
    </List>
  );
}
