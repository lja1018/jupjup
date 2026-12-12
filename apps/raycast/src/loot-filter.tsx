import { Action, ActionPanel, Alert, Clipboard, Color, confirmAlert, Detail, Icon, List, LocalStorage } from '@raycast/api';
import { lootFilterBases, parseLootFilterOverrides, setShown, type LootFilterGroupId, type LootFilterOverrides, type Rule } from '@jupjup/core';
import { LOOT_FILTER_TEXT as T, lootFilterScreen, type LootFilterItem } from '@jupjup/ui-core';
import { useEffect, useMemo, useState } from 'react';
import { catalog } from './data';
import type { ViewProps } from './menu';
import { nodeRuleStore } from './rule-store';

const OVERRIDES_KEY = 'lootFilter.overrides';

/** 전리품 필터 내보내기: 규칙 기본값 + 베이스별 제외·추가. 쓰던 필터는 클립보드에 있으면 이어 쓴다 */
export function LootFilter({ repoPath, mode, group, dropdown }: ViewProps & { group: LootFilterGroupId }) {
  const [rules, setRules] = useState<Rule[]>();
  const [overrides, setOverrides] = useState<LootFilterOverrides>();
  const [clipboard, setClipboard] = useState('');
  const [query, setQuery] = useState('');
  const [error, setError] = useState<string>();

  const readClipboard = () => Clipboard.readText().then((x) => setClipboard(x ?? ''), () => setClipboard(''));
  useEffect(() => {
    nodeRuleStore(repoPath)
      .load()
      .then(setRules, (e: unknown) => setError(String(e instanceof Error ? e.message : e)));
    LocalStorage.getItem<string>(OVERRIDES_KEY).then((x) => setOverrides(parseLootFilterOverrides(x)), () => setOverrides({}));
    void readClipboard();
  }, [repoPath]);

  const bases = useMemo(() => (rules ? lootFilterBases(catalog, rules) : undefined), [rules]);
  const screen = useMemo(
    () => (bases && overrides ? lootFilterScreen(catalog, { bases, overrides, group, query, existingText: clipboard, mode }) : undefined),
    [bases, overrides, group, query, clipboard, mode],
  );

  if (error) return <Detail markdown={`# 규칙을 읽지 못했습니다\n\n저장소 경로: \`${repoPath}\`\n\n\`\`\`\n${error}\n\`\`\``} />;

  const save = (next: LootFilterOverrides) => {
    setOverrides(next);
    void LocalStorage.setItem(OVERRIDES_KEY, JSON.stringify(next));
  };
  const set = (items: LootFilterItem[], shown: boolean) => save(setShown(items.map((x) => x.base), group, shown, overrides ?? {}));
  const reset = async () => {
    const ok = await confirmAlert({ title: T.reset, message: `바꾼 것 ${screen?.changes.length ?? 0}개를 지웁니다`, primaryAction: { title: '되돌리기', style: Alert.ActionStyle.Destructive } });
    if (ok) save({});
  };

  const common = screen && (
    <>
      <Action.CopyToClipboard title={T.copy} content={screen.payload} shortcut={{ modifiers: ['cmd', 'shift'], key: 'c' }} />
      <Action title="클립보드의 쓰던 필터 다시 읽기" icon={Icon.Clipboard} onAction={readClipboard} />
      {screen.changes.length > 0 && <Action title={T.reset} icon={Icon.ArrowCounterClockwise} style={Action.Style.Destructive} onAction={reset} />}
    </>
  );

  return (
    <List
      isLoading={!screen}
      filtering={false}
      throttle
      onSearchTextChange={setQuery}
      searchBarPlaceholder={T.search}
      searchBarAccessory={dropdown}
    >
      {screen && (
        <List.Section title={T.title}>
          <List.Item
            icon={Icon.CopyClipboard}
            title={T.copy}
            subtitle={screen.existing === 'merged' ? `이어 쓰는 규칙: ${screen.kept.join(', ') || '없음'}` : '쓰던 필터를 복사해 오면 골드·물약 규칙을 이어 씀'}
            accessories={[{ text: `바꾼 것 ${screen.changes.length}개`, tooltip: screen.changes.map((c) => c.text).join('\n') || T.summary }]}
            actions={<ActionPanel>{common}</ActionPanel>}
          />
        </List.Section>
      )}
      {screen?.sections.map((s) => (
        <List.Section key={s.title} title={s.title} subtitle={`${s.items.filter((x) => x.shown).length}/${s.items.length} ${T.shown}`}>
          {s.items.map((x) => (
            <List.Item
              key={x.base.code}
              icon={x.shown ? { source: Icon.Eye, tintColor: Color.Green } : { source: Icon.EyeDisabled, tintColor: Color.SecondaryText }}
              title={x.name}
              subtitle={x.reason}
              accessories={[...(x.changed ? [{ tag: { value: T.changed, color: Color.Orange } }] : []), { text: x.shown ? T.shown : T.hidden }]}
              actions={
                <ActionPanel>
                  <Action title={x.shown ? '숨기기' : '보이기'} icon={x.shown ? Icon.EyeDisabled : Icon.Eye} onAction={() => set([x], !x.shown)} />
                  {common}
                  <Action title={`${s.title} ${T.showAll}`} icon={Icon.Eye} onAction={() => set(s.items, true)} />
                  <Action title={`${s.title} ${T.hideAll}`} icon={Icon.EyeDisabled} onAction={() => set(s.items, false)} />
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      ))}
    </List>
  );
}
