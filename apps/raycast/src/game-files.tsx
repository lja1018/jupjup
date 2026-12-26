import { Action, ActionPanel, Color, confirmAlert, Detail, environment, getPreferenceValues, Icon, List, showInFinder, showToast, Toast } from '@raycast/api';
import { extractFiles, openGameFiles, parseSprite, type GameFiles as Game } from '@jupjup/casc';
import {
  extractConfirm, extractProgressText, extractResultText, fileSizeText, folderExtract, GAME_FILES_TEXT as T, gameFilesScreen, parsePreviewTable, PREVIEW_TEXT, previewKind, previewRows, spriteInfo,
  TEXT_PREVIEW_BYTES, type GameFilesExtract, type PreviewTable,
} from '@jupjup/ui-core';
import { mkdir } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { useEffect, useMemo, useState } from 'react';
import { nodeCascHost, nodeFileWriter } from './game-files-host';
import type { ViewProps } from './menu';
import { encodePng } from './png';

const host = nodeCascHost(environment.supportPath);

/** 메뉴를 오가도 다시 읽지 않게 (명령을 닫으면 사라지고, 다음에 열 때 새 버전이 있는지 다시 본다) */
let opened: Game | undefined;

/** 꺼낸 파일을 저장할 폴더 (설정, 기본 = 내려받기/jupjup) */
const destination = () => getPreferenceValues<{ gameFilesFolder?: string }>().gameFilesFolder || join(homedir(), 'Downloads', 'jupjup');

let running = false;

/** 확인을 받고 꺼낸다. 한 번에 하나만 */
async function runExtract(game: Game, extract: GameFilesExtract, { ask = true } = {}) {
  if (running) return void (await showToast({ style: Toast.Style.Failure, title: T.busy }));
  running = true;
  try {
    const root = destination();
    if (ask && !(await confirmAlert({ ...extractConfirm(extract, root), primaryAction: { title: T.confirm } }))) return;
    let cancelled = false;
    const items = extract.plan();
    const toast = await showToast({
      style: Toast.Style.Animated,
      title: extract.title,
      primaryAction: { title: T.cancel, onAction: () => void (cancelled = true) },
    });
    try {
      await mkdir(root, { recursive: true });
      let shown = Date.now();
      const result = await extractFiles(game, items, nodeFileWriter(root), {
        isCancelled: () => cancelled,
        onProgress(p) {
          // 토스트 갱신이 몰리지 않게
          if (Date.now() - shown < 200) return;
          shown = Date.now();
          Object.assign(toast, extractProgressText(p));
        },
      });
      const text = extractResultText(result);
      // 하나면 그 파일, 여럿이면 버전 폴더(raw/<버전> 또는 <버전>)를 연다
      const parts = items[0]!.to.split('/');
      const show = join(root, ...(items.length === 1 ? parts : parts.slice(0, parts[0] === 'raw' ? 2 : 1)));
      Object.assign(toast, {
        style: text.tone === 'success' ? Toast.Style.Success : Toast.Style.Failure,
        title: text.title,
        message: text.message ?? show,
        primaryAction: result.done ? { title: T.showResult, onAction: () => void showInFinder(show) } : undefined,
      });
    } catch (e) {
      Object.assign(toast, { style: Toast.Style.Failure, title: T.extractFile, message: e instanceof Error ? e.message : String(e), primaryAction: undefined });
    }
  } finally {
    running = false;
  }
}

/** 지금 게임 버전의 파일 찾기·미리보기·꺼내기 (내용은 모두 ui-core gameFilesScreen). 꺼낸 것은 감정 결과에 쓰지 않는다 */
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
            icon={typeof previewKind(f.name, 0) === 'string' ? Icon.Document : Icon.BlankDocument}
            title={f.name}
            {...(f.where ? { subtitle: f.where } : {})}
            accessories={[{ text: f.size }]}
            actions={
              <ActionPanel>
                <Action.Push title={T.preview} icon={Icon.Eye} target={<Preview game={game} file={f.file} />} />
                <ExtractFileAction game={game} file={f.file} />
                {common}
              </ActionPanel>
            }
          />
        ))}
      </List.Section>
    </List>
  );
}

/** 파일 하나는 묻지 않고 바로 */
function ExtractFileAction({ game, file }: { game: Game; file: number }) {
  const { list } = game;
  const extract: GameFilesExtract = { title: T.extractFile, detail: fileSizeText(list.size[file]!), plan: () => [{ file, to: `${game.version}/${list.path(file)}` }] };
  return <Action title={T.extractFile} icon={Icon.Download} shortcut={{ macOS: { modifiers: ['cmd'], key: 'e' }, Windows: { modifiers: ['ctrl'], key: 'e' } }} onAction={() => runExtract(game, extract, { ask: false })} />;
}

type Loaded = { kind: 'table'; table: PreviewTable } | { kind: 'markdown'; markdown: string };

async function loadPreview(game: Game, file: number): Promise<Loaded> {
  const path = game.list.path(file);
  const size = game.list.size[file]!;
  const kind = previewKind(path, size);
  const text = (b: Uint8Array) => new TextDecoder().decode(b);
  /** 내용 안의 ``` 에 끊기지 않게 더 긴 울타리를 쓴다 */
  const block = (s: string, cut: boolean) => `${cut ? `${PREVIEW_TEXT.cut}\n\n` : ''}\`\`\`\`\`\`\n${s}\n\`\`\`\`\`\``;
  if (typeof kind !== 'string') return { kind: 'markdown', markdown: `# ${path.slice(path.lastIndexOf('/') + 1)}\n\n${fileSizeText(size)}\n\n${kind.reason}` };
  if (kind === 'sprite') {
    const s = parseSprite(await game.read(file));
    return { kind: 'markdown', markdown: `![](data:image/png;base64,${encodePng(s.width, s.height, s.rgba).toString('base64')})\n\n${spriteInfo(s)}` };
  }
  if (kind === 'table') {
    const all = text(await game.read(file));
    const table = parsePreviewTable(all);
    return table ? { kind: 'table', table } : { kind: 'markdown', markdown: block(all.slice(0, TEXT_PREVIEW_BYTES), all.length > TEXT_PREVIEW_BYTES) };
  }
  const start = (await game.readStart(file, TEXT_PREVIEW_BYTES)).subarray(0, TEXT_PREVIEW_BYTES);
  return { kind: 'markdown', markdown: block(text(start), start.length < size) };
}

function Preview({ game, file }: { game: Game; file: number }) {
  const [loaded, setLoaded] = useState<Loaded>();
  useEffect(() => {
    loadPreview(game, file).then(setLoaded, (e: unknown) => setLoaded({ kind: 'markdown', markdown: `# ${PREVIEW_TEXT.failed}\n\n${e instanceof Error ? e.message : String(e)}` }));
  }, [game, file]);
  const path = game.list.path(file);
  const actions = (
    <ActionPanel>
      <ExtractFileAction game={game} file={file} />
      <Action.CopyToClipboard title="경로 복사" content={path} />
    </ActionPanel>
  );
  if (loaded?.kind === 'table') return <TablePreview table={loaded.table} title={path} actions={actions} />;
  return <Detail navigationTitle={path} isLoading={!loaded} markdown={loaded?.markdown ?? PREVIEW_TEXT.loading} actions={actions} />;
}

/** 열이 많아(무기 160개) 한 줄에 다 못 넣으므로 행을 고르면 오른쪽에 그 행의 칸을 보인다 (빈 칸은 뺌) */
function TablePreview({ table, title, actions }: { table: PreviewTable; title: string; actions: React.ReactElement }) {
  const [query, setQuery] = useState('');
  const shown = useMemo(() => previewRows(table, query), [table, query]);
  return (
    <List filtering={false} throttle onSearchTextChange={setQuery} isShowingDetail={shown.rows.length > 0} navigationTitle={title} searchBarPlaceholder={PREVIEW_TEXT.searchRows}>
      <List.EmptyView title={PREVIEW_TEXT.noRows} actions={actions} />
      <List.Section title={shown.title}>
        {shown.rows.map(({ key, cells }) => (
          <List.Item
            key={key}
            title={cells.find((c) => c.trim()) ?? ''}
            accessories={[{ text: String(key + 2) }]}
            detail={
              <List.Item.Detail
                metadata={
                  <List.Item.Detail.Metadata>
                    {table.columns.flatMap((c, i) => (cells[i] ? [<List.Item.Detail.Metadata.Label key={i} title={c || `${i + 1}열`} text={cells[i]} />] : []))}
                  </List.Item.Detail.Metadata>
                }
              />
            }
            actions={actions}
          />
        ))}
      </List.Section>
    </List>
  );
}
