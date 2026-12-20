import { Action, ActionPanel, Clipboard, Color, Detail, showToast, Toast, getPreferenceValues, Icon, Keyboard, List } from '@raycast/api';
import { RECORD_IDLE_MS, type DisplayMode } from '@jupjup/core';
import { appraiseScreen, copyNotice, favoriteToggle, historySections, ITEM_COLOR, languageSwitch, parseDisplayMode, parseTraderieFilter, QUALITY_COLOR, type Action as LayoutAction, type ResultGroup, type ResultItem, type Row, type Section, type Tag, type Tone, versionText } from '@jupjup/ui-core';
import { useEffect, useMemo, useState, useSyncExternalStore } from 'react';
import { version } from '../../../package.json';
import { REPO_PATH } from './build.generated';
import { useCommitHangul } from './commit-hangul';
import { catalog } from './data';
import { Defense } from './defense';
import { Fcr } from './fcr';
import { Gamble } from './gamble';
import { FavoriteAction, historyList, historyStore } from './history';
import { LootFilter } from './loot-filter';
import { LanguageAction, MenuActions, MenuDropdown, type MenuValue, type ViewProps } from './menu';
import { emptyMarkdown, isMarkdownSection, itemMarkdown, type Loaded } from './render';
import { loadSideFiles, ruleStore } from './rule-store';
import { UpdateActions, useUpdate } from './update';

/** 감정 화면 제목과 모든 화면의 동작 패널에 보인다 */
const VERSION = versionText(version, catalog.patch, REPO_PATH !== null);

interface Prefs {
  displayMode?: DisplayMode;
  traderieLadder?: string;
  traderieMode?: string;
}

type TagColor = Color | { light: string; dark: string };

/** 접사 종류 뱃지 색 (그 외 종류는 회색) */
const SLOT_COLOR: Record<string, TagColor> = { craft: Color.Orange, prefix: Color.Blue, suffix: Color.Purple, auto: Color.Orange, superior: Color.Orange, staff: Color.Green, larzuk: Color.Yellow };

/** 속성 옵션 색 (파레 주황, 라레 노랑, 콜레 하늘, 포레 초록, 올레·레지합 자홍, 피·라흡 빨강, 마나·마흡 남색(콜레 하늘색과 구분)) — 접사 종류 색보다 우선 */
const ELEMENT_COLOR: Record<string, TagColor> = {
  fire: Color.Orange,
  light: Color.Yellow,
  cold: { light: '#1E9BD7', dark: '#5BC8F5' },
  poison: Color.Green,
  all: Color.Magenta,
  life: Color.Red,
  mana: { light: '#2A4FD6', dark: '#7B8CFF' },
};

const TONE_COLOR: Partial<Record<Tone, TagColor>> = { rune: Color.Orange, socket: Color.Yellow, itemType: Color.Blue, muted: Color.SecondaryText };

/** 레이아웃의 색 의미 → Raycast 색 (없으면 기본) */
function toneColor(tone: Tone): TagColor | undefined {
  const [kind, key = ''] = tone.split('.');
  if (kind === 'quality') return QUALITY_COLOR[key];
  if (kind === 'slot') return SLOT_COLOR[key] ?? Color.SecondaryText;
  if (kind === 'itemColor') return ITEM_COLOR[key];
  if (kind === 'element') return ELEMENT_COLOR[key];
  return TONE_COLOR[tone];
}

/** 결과를 실제로 썼을 때 (최근 검색에 바로 남긴다). 상세의 링크는 누른 것을 알 수 없어 빠진다 */
type OnUse = () => void;

async function copyTag(copy: string, full: string | undefined, onUse: OnUse) {
  onUse();
  await Clipboard.copy(copy);
  await showToast({ style: Toast.Style.Success, ...copyNotice(copy, full) });
}

/** 태그 하나 — 아이템 이름·옵션은 클릭하면 복사(알림에 정확한 명칭도), 그 외에는 정확한 명칭이 있으면 알림으로 */
const tagItem = (onUse: OnUse) => (x: Tag, i: number) => {
  const color = toneColor(x.tone);
  const { copy, full } = x;
  const onAction = copy ? () => copyTag(copy, full, onUse) : full ? () => showToast({ style: Toast.Style.Success, title: full }) : undefined;
  return (
    <List.Item.Detail.Metadata.TagList.Item
      key={`${i}-${x.text}`}
      text={x.text}
      {...(color ? { color } : {})}
      {...(onAction ? { onAction } : {})}
    />
  );
};

/** 메타데이터 한 줄: 태그가 있으면 태그 줄, 없으면 라벨. 라벨은 클릭할 수 없어서 복사할 이름은 태그로 그린다 */
function metadataRow(r: Row, key: string, onUse: OnUse) {
  const tags = r.tags ?? (r.copy && r.value ? [{ text: r.value, tone: 'name' as const, copy: r.copy }] : undefined);
  return tags ? (
    <List.Item.Detail.Metadata.TagList key={key} title={r.text}>
      {tags.map(tagItem(onUse))}
    </List.Item.Detail.Metadata.TagList>
  ) : (
    <List.Item.Detail.Metadata.Label key={key} title={r.text} {...(r.value ? { text: r.value } : {})} />
  );
}

const isOpen = (a: LayoutAction): a is Extract<LayoutAction, { id: 'open' }> => a.id === 'open';

/** 상세 메타데이터: 아이템 그룹은 [아이템 뱃지] ─ 필수 ─ 추가, 룬워드는 이름·룬·소켓·패치, 조합법은 이름·재료. 끝에 링크(트레더리) */
function metadata(group: ResultGroup, sections: Section[], list: LayoutAction[], onUse: OnUse) {
  const links = list.filter(isOpen);
  const item = group.kind === 'item';
  return (
    <List.Item.Detail.Metadata>
      {item && (
        <List.Item.Detail.Metadata.TagList title="아이템">
          {group.header.tags.map(tagItem(onUse))}
        </List.Item.Detail.Metadata.TagList>
      )}
      {sections
        .filter((s) => !isMarkdownSection(s))
        .flatMap((s) => [
          ...(item ? [<List.Item.Detail.Metadata.Separator key={`${s.role}-sep`} />] : []),
          ...s.rows.map((r, i) => metadataRow(r, `${s.role}-${i}`, onUse)),
        ])}
      {links.length > 0 && <List.Item.Detail.Metadata.Separator />}
      {links.map((a, i) => (
        <List.Item.Detail.Metadata.Link key={a.payload} title={i ? '' : '판매 목록'} text={a.label} target={a.payload} />
      ))}
    </List.Item.Detail.Metadata>
  );
}

function actions(list: LayoutAction[], menuActions: ViewProps['menuActions'], onUse?: OnUse) {
  const copy = list.filter((a) => a.id === 'copy');
  const open = list.filter(isOpen);
  return (
    <ActionPanel>
      {copy.map((a) => (
        <Action.CopyToClipboard key={a.label} title={a.label} content={a.payload} onCopy={onUse} />
      ))}
      {open.map((a, i) => (
        <Action.OpenInBrowser key={a.payload} title={a.label} url={a.payload} onOpen={onUse} {...(i ? {} : { shortcut: Keyboard.Shortcut.Common.Open })} />
      ))}
      {menuActions}
    </ActionPanel>
  );
}

function resultItem(group: ResultGroup, x: ResultItem, menuActions: ViewProps['menuActions'], onUse: OnUse) {
  const tooltip = x.tooltip ?? x.title;
  const list = [...x.actions, ...group.actions];
  return (
    <List.Item
      key={x.key}
      {...(group.kind === 'runewords' ? { icon: Icon.Hashtag } : group.kind === 'runes' ? { icon: Icon.CircleFilled } : group.kind === 'crafts' ? { icon: Icon.Hammer } : {})}
      title={{ value: x.title, tooltip }}
      {...(x.subtitle ? { subtitle: { value: x.subtitle, tooltip } } : {})}
      accessories={x.accessories.map((a) => ({ text: a.text, ...(a.full ? { tooltip: a.full } : {}) }))}
      detail={<List.Item.Detail markdown={itemMarkdown(group, x)} metadata={metadata(group, x.detail, list, onUse)} />}
      actions={actions(list, menuActions, onUse)}
    />
  );
}

/** 명령 하나("줍줍") 안의 메뉴. 열면 아이템 감정, 검색창 옆 메뉴로 전리품 필터·도박·광패·방어력 전환 */
export default function Command() {
  const prefs = getPreferenceValues<Prefs>();
  const baseMode = parseDisplayMode(prefs.displayMode, 'ko');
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
          {update && <UpdateActions {...update} />}
        </ActionPanel.Section>
      </>
    ),
  };
  const View = { appraise: Appraise, 'loot-filter': LootFilter, gamble: Gamble, fcr: Fcr, defense: Defense }[menu];
  return <View {...props} />;
}

/** 키워드 한 줄 감정: "매직 모너크" → 모너크·매직에서 성립하는 규칙(쓸모있는 옵션)만 */
function Appraise({ mode, dropdown, menuActions }: ViewProps) {
  const [text, setText] = useState('');
  const traderie = useMemo(() => {
    const { traderieLadder: ladder, traderieMode: mode } = getPreferenceValues<Prefs>();
    return parseTraderieFilter({ ladder, mode });
  }, []);
  const [data, setData] = useState<Loaded>();
  const [error, setError] = useState<string>();

  useEffect(() => {
    Promise.all([ruleStore.load(), loadSideFiles()])
      .then(([rules, side]) => setData({ rules, ...side }))
      .catch((e: unknown) => setError(String(e instanceof Error ? e.message : e)));
  }, []);

  const screen = useMemo(() => (data ? appraiseScreen(catalog, { query: text, rules: data.rules, notes: data.notes, mode, traderie }) : undefined), [data, text, mode, traderie]);

  const suggestions = screen?.empty?.suggestions ?? [];
  const { searchProps, replaceText } = useCommitHangul(text, setText, { ready: !!screen?.groups.length || suggestions.length > 0 });

  const history = useSyncExternalStore(historyStore.subscribe, historyStore.get);
  const blank = !text.trim();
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
      {screen?.groups.map((g) => (
        <List.Section key={g.key} title={g.header.title} {...(g.header.subtitle ? { subtitle: g.header.subtitle } : {})}>
          {g.empty ? (
            <List.Item
              title={g.empty.title}
              icon={Icon.XMarkCircle}
              detail={<List.Item.Detail markdown={emptyMarkdown(g)} metadata={metadata(g, [], g.actions, onUse)} />}
              actions={actions(g.actions, resultMenu, onUse)}
            />
          ) : (
            g.items.map((x) => resultItem(g, x, resultMenu, onUse))
          )}
        </List.Section>
      ))}
    </List>
  );
}
