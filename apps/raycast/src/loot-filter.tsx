import { Action, ActionPanel, Clipboard, Color, Detail, Icon, List, LocalStorage, showToast, Toast } from '@raycast/api';
import { eachLootFilterBase, type LootFilterBase } from '@jupjup/core';
import { LOOT_FILTER_TEXT as T, lootFilterScreen, parseLootFilterState, serializeLootFilterState, type LootFilterOption, type LootFilterState } from '@jupjup/ui-core';
import { useEffect, useMemo, useState } from 'react';
import { catalog } from './data';
import type { ViewProps } from './menu';
import { nodeRuleStore } from './rule-store';

const STATE_KEY = 'lootFilter.state';
const PROGRESS_ICONS = [Icon.Circle, Icon.CircleProgress25, Icon.CircleProgress50, Icon.CircleProgress75, Icon.CircleProgress100];
const progressIcon = (ratio: number) => PROGRESS_ICONS[Math.round(ratio * 4)]!;

const CONTROL_ICONS: Record<string, Icon> = { 'copy-now': Icon.CopyClipboard, back: Icon.ArrowLeft, skip: Icon.Forward, start: Icon.House };
const OPTION_ICONS: Record<string, Icon> = {
  begin: Icon.CopyClipboard, yes: Icon.CopyClipboard, saved: Icon.CopyClipboard, finish: Icon.CopyClipboard, detail: Icon.List, continue: Icon.Forward,
  default: Icon.Star, show: Icon.Eye, hide: Icon.EyeDisabled, pick: Icon.BulletPoints, picked: Icon.ArrowRight, start: Icon.House,
};

/** 전리품 필터 만들기 (질문 하나씩 — 흐름은 ui-core lootFilterScreen). 쓰던 필터는 클립보드에 있으면 이어 쓴다 */
export function LootFilter({ repoPath, mode, dropdown, menuActions }: ViewProps) {
  const [bases, setBases] = useState<LootFilterBase[]>();
  const [loaded, setLoaded] = useState(0);
  const [state, setState] = useState<LootFilterState>();
  const [clipboard, setClipboard] = useState('');
  const [error, setError] = useState<string>();

  const readClipboard = () => Clipboard.readText().then((x) => setClipboard(x ?? ''), () => setClipboard(''));
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      const rules = await nodeRuleStore(repoPath).load();
      const work = eachLootFilterBase(catalog, rules);
      let r = work.next();
      for (; !r.done; r = work.next()) {
        if (r.value.done % 25 !== 0) continue;
        setLoaded(r.value.done / r.value.total);
        await new Promise((resolve) => setTimeout(resolve)); // 진행률을 그릴 틈
        if (cancelled) return;
      }
      setBases(r.value);
    };
    load().catch((e: unknown) => setError(String(e instanceof Error ? e.message : e)));
    LocalStorage.getItem<string>(STATE_KEY).then((x) => setState(parseLootFilterState(x)), () => setState(parseLootFilterState(null)));
    void readClipboard();
    return () => {
      cancelled = true;
    };
  }, [repoPath]);

  const screen = useMemo(
    () => (bases && state ? lootFilterScreen(catalog, { bases, state, existingText: clipboard, mode }) : undefined),
    [bases, state, clipboard, mode],
  );

  if (error) return <Detail markdown={`# 규칙을 읽지 못했습니다\n\n저장소 경로: \`${repoPath}\`\n\n\`\`\`\n${error}\n\`\`\``} actions={<ActionPanel>{menuActions}</ActionPanel>} />;
  // isLoading 이면 Raycast 가 EmptyView 대신 기본 화면(No Results)을 보이므로 켜지 않고, 가운데에 진행률을 그린다
  if (!screen) {
    return (
      <List key="loading" searchBarAccessory={dropdown}>
        <List.EmptyView icon={{ source: progressIcon(loaded), tintColor: Color.Orange }} title={`${T.loading}… ${Math.round(loaded * 100)}%`} actions={<ActionPanel>{menuActions}</ActionPanel>} />
      </List>
    );
  }

  const choose = async (o: LootFilterOption) => {
    if (o.copy !== undefined) {
      await Clipboard.copy(o.copy);
      await showToast({ style: Toast.Style.Success, title: T.copied });
    }
    setState(o.next);
    await LocalStorage.setItem(STATE_KEY, serializeLootFilterState(o.next));
  };

  const copyNow = screen.controls.find((c) => c.id === 'copy-now');
  const back = screen.controls.find((c) => c.id === 'back');
  const actions = (o: LootFilterOption, title = o.title) => (
    <ActionPanel>
      <Action title={title} onAction={() => choose(o)} />
      {copyNow && copyNow !== o && <Action title={copyNow.title} icon={Icon.CopyClipboard} shortcut={{ modifiers: ['cmd', 'shift'], key: 'c' }} onAction={() => choose(copyNow)} />}
      {back && back !== o && <Action title={back.title} icon={Icon.ArrowLeft} shortcut={{ modifiers: ['cmd'], key: 'arrowLeft' }} onAction={() => choose(back)} />}
      <Action title="클립보드의 쓰던 필터 다시 읽기" icon={Icon.Clipboard} onAction={readClipboard} />
      {menuActions}
    </ActionPanel>
  );
  const { progress } = screen;

  return (
    // key: 질문이 바뀌면 선택 위치·검색어를 처음으로
    <List key={screen.key} searchBarPlaceholder={screen.title} searchBarAccessory={dropdown} {...(progress ? { navigationTitle: `${T.title} ${progress.current}/${progress.total}` } : {})}>
      <List.Section title={`${progress ? `${progress.current}/${progress.total}  ` : ''}${screen.title}`} {...(screen.description ? { subtitle: screen.description } : {})}>
        {screen.options.map((o) => (
          <List.Item
            key={o.id}
            icon={OPTION_ICONS[o.id] ?? Icon.Circle}
            title={o.title}
            {...(o.subtitle ? { subtitle: o.subtitle } : {})}
            {...(o.selected ? { accessories: [{ icon: { source: Icon.Checkmark, tintColor: Color.Green }, tooltip: '지금 고른 답' }] } : {})}
            actions={actions(o)}
          />
        ))}
      </List.Section>
      {screen.picks.length > 0 && (
        <List.Section title="베이스">
          {screen.picks.map((p) => (
            <List.Item
              key={p.id}
              icon={p.shown ? { source: Icon.Eye, tintColor: Color.Green } : { source: Icon.EyeDisabled, tintColor: Color.SecondaryText }}
              title={p.title}
              {...(p.subtitle ? { subtitle: p.subtitle } : {})}
              keywords={p.keywords}
              accessories={[{ text: p.shown ? T.shown : T.hidden }]}
              actions={actions(p, p.shown ? '숨기기' : '보이기')}
            />
          ))}
        </List.Section>
      )}
      {screen.controls.length > 0 && (
        <List.Section title="이동">
          {screen.controls.map((o) => (
            <List.Item key={o.id} icon={CONTROL_ICONS[o.id] ?? Icon.Circle} title={o.title} {...(o.subtitle ? { subtitle: o.subtitle } : {})} actions={actions(o)} />
          ))}
        </List.Section>
      )}
      {(screen.key === 'start' || screen.key === 'confirm') && (
        <List.Section title="쓰던 필터">
          <List.Item
            icon={screen.existing.state === 'merged' ? { source: Icon.CheckCircle, tintColor: Color.Green } : Icon.Info}
            title={screen.existing.text}
            actions={
              <ActionPanel>
                <Action title="클립보드의 쓰던 필터 다시 읽기" icon={Icon.Clipboard} onAction={readClipboard} />
                {menuActions}
              </ActionPanel>
            }
          />
        </List.Section>
      )}
    </List>
  );
}
