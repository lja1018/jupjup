import { Action, ActionPanel, Color, confirmAlert, environment, getPreferenceValues, Icon, List, showInFinder, showToast, Toast } from '@raycast/api';
import { extractFiles, openGameFiles, type GameFiles as Game } from '@jupjup/casc';
import { extractConfirm, extractDoneText, extractProblem, extractProgressText, fileExtract, folderExtract, GAME_FILES_TEXT as T, gameFilesScreen, type GameFilesExtract } from '@jupjup/ui-core';
import { rm } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { useEffect, useMemo, useState } from 'react';
import { nodeCascHost, nodeFileWriter, zipFolder } from './game-files-host';
import type { ViewProps } from './menu';

const host = nodeCascHost(environment.supportPath);

/** 메뉴를 오가도 다시 읽지 않게 (명령을 닫으면 사라지고, 다음에 열 때 새 버전이 있는지 다시 본다) */
let opened: Game | undefined;

/** 꺼낸 파일을 저장할 폴더 (설정, 기본 = 내려받기/jupjup) */
const destination = () => getPreferenceValues<{ gameFilesFolder?: string }>().gameFilesFolder || join(homedir(), 'Downloads', 'jupjup');

let running = false;

/** 여럿이면 확인을 받아 zip 하나로, 하나면 묻지 않고 그 파일만. 한 번에 하나씩 */
async function runExtract(game: Game, extract: GameFilesExtract) {
  if (running) return void (await showToast({ style: Toast.Style.Failure, title: T.busy }));
  running = true;
  // 다 받은 뒤에 묶으므로 받는 동안은 확장 폴더에 둔다 (전에 멈춘 것이 남아 있으면 지운다)
  const temp = join(environment.supportPath, 'game-files-extract');
  try {
    const root = destination();
    if (extract.zip && !(await confirmAlert({ ...extractConfirm(extract, root), primaryAction: { title: T.confirm } }))) return;
    let cancelled = false;
    const toast = await showToast({ style: Toast.Style.Animated, title: extract.title, primaryAction: { title: T.cancel, onAction: () => void (cancelled = true) } });
    const fail = (text: { title: string; message: string }) => Object.assign(toast, { style: Toast.Style.Failure, primaryAction: undefined, ...text });
    try {
      await rm(temp, { recursive: true, force: true });
      const items = extract.plan();
      let shown = Date.now();
      const result = await extractFiles(game, items, nodeFileWriter(extract.zip ? temp : root), {
        isCancelled: () => cancelled,
        onProgress(p) {
          // 토스트 갱신이 몰리지 않게
          if (Date.now() - shown < 200) return;
          shown = Date.now();
          Object.assign(toast, extractProgressText(p));
        },
      });
      const problem = extractProblem(result);
      if (problem) return void fail(problem);
      const saved = join(root, ...(extract.zip ?? items[0]!.to).split('/'));
      if (extract.zip) {
        Object.assign(toast, { title: T.zipping, message: extract.zip, primaryAction: undefined });
        await zipFolder(temp, saved);
      }
      Object.assign(toast, { style: Toast.Style.Success, title: extractDoneText(result.done), message: saved, primaryAction: { title: T.showResult, onAction: () => void showInFinder(saved) } });
    } catch (e) {
      fail({ title: T.failed, message: e instanceof Error ? e.message : String(e) });
    }
  } finally {
    await rm(temp, { recursive: true, force: true }).catch(() => {});
    running = false;
  }
}

/** 지금 게임 버전의 파일 찾기·꺼내기 (내용은 모두 ui-core gameFilesScreen). 꺼낸 것은 감정 결과에 쓰지 않는다 */
export function GameFiles({ dropdown, menuActions }: ViewProps) {
  const [game, setGame] = useState(opened);
  const [ratio, setRatio] = useState(0);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [folder, setFolder] = useState('');
  const [query, setQuery] = useState('');

  useEffect(() => {
    if (opened && attempt === 0) return;
    let stale = false;
    setError(undefined);
    setRatio(0);
    setGame(undefined);
    openGameFiles(host, { refresh: attempt > 0, onProgress: (p) => !stale && setRatio(p.ratio) }).then(
      (g) => {
        opened = g;
        if (!stale) setGame(g);
      },
      (e: unknown) => !stale && setError(e instanceof Error ? e.message : String(e)),
    );
    return () => {
      stale = true;
    };
  }, [attempt]);

  const screen = useMemo(() => (game ? gameFilesScreen(game.list, { folder, query }) : undefined), [game, folder, query]);

  const refresh = <Action title={error ? T.retry : T.refresh} icon={Icon.ArrowClockwise} onAction={() => setAttempt((n) => n + 1)} />;
  // isLoading 이면 Raycast 가 EmptyView 대신 기본 화면을 보이므로 켜지 않고, 가운데에 진행률을 그린다
  if (!game || !screen) {
    const title = error ? T.loadFailed : `${T.loading}… ${Math.round(ratio * 100)}%`;
    return (
      <List key="loading" searchBarAccessory={dropdown}>
        <List.EmptyView
          icon={error ? { source: Icon.XMarkCircle, tintColor: Color.Red } : { source: Icon.Download, tintColor: Color.Orange }}
          title={title}
          {...(error ? { description: error } : {})}
          actions={<ActionPanel>{error && refresh}{menuActions}</ActionPanel>}
        />
      </List>
    );
  }

  const go = (to: string) => {
    setFolder(to);
    setQuery('');
  };
  const { parent, data, all } = screen;
  const common = (
    <>
      {all && <Action title={`${all.title} (${all.detail})`} icon={Icon.Download} shortcut={{ macOS: { modifiers: ['cmd', 'shift'], key: 'e' }, Windows: { modifiers: ['ctrl', 'shift'], key: 'e' } }} onAction={() => runExtract(game, all)} />}
      {parent !== undefined && <Action title={T.up} icon={Icon.ArrowUp} shortcut={{ macOS: { modifiers: ['cmd'], key: 'arrowUp' }, Windows: { modifiers: ['ctrl'], key: 'arrowUp' } }} onAction={() => go(parent)} />}
      {refresh}
      {menuActions}
    </>
  );

  return (
    // key: 폴더를 옮기면 선택 위치를 처음으로
    <List key={`files:${folder}`} filtering={false} throttle searchText={query} onSearchTextChange={setQuery} navigationTitle={`${T.title} ${screen.title}`} searchBarPlaceholder={T.placeholder} searchBarAccessory={dropdown}>
      <List.EmptyView icon={Icon.MagnifyingGlass} title={T.empty} description={T.emptyHint} actions={<ActionPanel>{common}</ActionPanel>} />
      {data && (
        <List.Item
          icon={{ source: Icon.Download, tintColor: Color.Orange }}
          title={data.title}
          subtitle={'error' in data ? data.error : data.detail}
          actions={<ActionPanel>{'error' in data ? null : <Action title={data.title} icon={Icon.Download} onAction={() => runExtract(game, data)} />}{common}</ActionPanel>}
        />
      )}
      {parent !== undefined && !query && <List.Item icon={Icon.ArrowUp} title={T.up} subtitle={folder} actions={<ActionPanel><Action title={T.up} icon={Icon.ArrowUp} onAction={() => go(parent)} />{common}</ActionPanel>} />}
      {screen.folders.length > 0 && (
        <List.Section title={T.folders}>
          {screen.folders.map((f) => (
            <List.Item
              key={f.path}
              icon={Icon.Folder}
              title={f.name}
              accessories={[{ text: f.count }]}
              actions={
                <ActionPanel>
                  <Action title={T.openFolder} icon={Icon.Folder} onAction={() => go(f.path)} />
                  <Action title={T.extractFolder} icon={Icon.Download} shortcut={{ macOS: { modifiers: ['cmd'], key: 'e' }, Windows: { modifiers: ['ctrl'], key: 'e' } }} onAction={() => runExtract(game, folderExtract(game.list, f.path))} />
                  {common}
                </ActionPanel>
              }
            />
          ))}
        </List.Section>
      )}
      <List.Section title={screen.filesTitle} {...(screen.more ? { subtitle: screen.more } : {})}>
        {screen.files.map((f) => (
          <List.Item
            key={f.file}
            icon={Icon.Document}
            title={f.name}
            {...(f.where ? { subtitle: f.where } : {})}
            accessories={[{ text: f.size }]}
            actions={
              <ActionPanel>
                <Action title={T.extractFile} icon={Icon.Download} onAction={() => runExtract(game, fileExtract(game.list, f.file))} />
                <Action.CopyToClipboard title="경로 복사" content={game.list.path(f.file)} />
                {common}
              </ActionPanel>
            }
          />
        ))}
      </List.Section>
    </List>
  );
}
