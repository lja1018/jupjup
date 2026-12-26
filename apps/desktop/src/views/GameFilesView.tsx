import { extractFiles, openGameFiles, type GameFiles } from '@jupjup/casc';
import { extractConfirm, extractDoneText, extractProblem, extractProgressText, fileExtract, folderExtract, GAME_FILES_TEXT as T, gameFilesScreen, type GameFilesExtract } from '@jupjup/ui-core';
import { invoke } from '@tauri-apps/api/core';
import { useEffect, useMemo, useRef, useState } from 'react';
import { tauriCascHost, tauriFileWriter } from '../game-files/host';
import { useArrowFocus } from '../keyboard';

/** 탭을 오가도 다시 읽지 않게 */
let opened: GameFiles | undefined;

/** 꺼내기 상태. saved = 저장한 이름 (있으면 '저장한 곳 열기') */
type Job =
  | { kind: 'ask'; extract: GameFilesExtract; title: string; message: string }
  | { kind: 'run'; title: string; message?: string; ratio?: number; cancel?: () => void }
  | { kind: 'done'; tone: 'success' | 'error'; title: string; message: string; saved?: string };

const reason = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** 지금 게임 버전의 파일 찾기·꺼내기 (내용·문구는 모두 ui-core gameFilesScreen). 데스크톱 앱에서만 — 꺼낸 것은 감정 결과에 쓰지 않는다. 꺼내는 중에 탭을 옮겨도 이어지게 App 이 숨기기만 한다 */
export function GameFilesView() {
  const [game, setGame] = useState(opened);
  const [ratio, setRatio] = useState(0);
  const [error, setError] = useState<string>();
  const [attempt, setAttempt] = useState(0);
  const [folder, setFolder] = useState('');
  const [query, setQuery] = useState('');
  const [job, setJob] = useState<Job>();
  const root = useRef<HTMLElement>(null);
  useArrowFocus(root);

  useEffect(() => {
    if (opened && attempt === 0) return;
    let stale = false;
    setError(undefined);
    setRatio(0);
    setGame(undefined);
    openGameFiles(tauriCascHost, { refresh: attempt > 0, onProgress: (p) => !stale && setRatio(p.ratio) }).then(
      (g) => {
        opened = g;
        if (!stale) setGame(g);
      },
      (e: unknown) => !stale && setError(reason(e)),
    );
    return () => {
      stale = true;
    };
  }, [attempt]);

  const screen = useMemo(() => (game ? gameFilesScreen(game.list, { folder, query }) : undefined), [game, folder, query]);
  const busy = job?.kind === 'run';

  if (!game || !screen) {
    return (
      <main ref={root} className="game-files">
        {error ? (
          <>
            <p className="err">{T.loadFailed}: {error}</p>
            <button onClick={() => setAttempt((n) => n + 1)}>{T.retry}</button>
          </>
        ) : (
          <p className="muted">{T.loading}… {Math.round(ratio * 100)}% <progress value={ratio} /></p>
        )}
      </main>
    );
  }

  const run = async (extract: GameFilesExtract) => {
    let cancelled = false;
    const cancel = () => void (cancelled = true);
    setJob({ kind: 'run', title: extract.title, cancel });
    try {
      await invoke('game_files_clear');
      const items = extract.plan();
      let shown = 0;
      const result = await extractFiles(game, items, tauriFileWriter, {
        isCancelled: () => cancelled,
        onProgress(p) {
          if (Date.now() - shown < 100) return;
          shown = Date.now();
          setJob({ kind: 'run', ...extractProgressText(p), ratio: p.ratio, cancel });
        },
      });
      const problem = extractProblem(result);
      if (problem) return setJob({ kind: 'done', tone: 'error', ...problem });
      if (extract.zip) setJob({ kind: 'run', title: T.zipping, message: extract.zip });
      const name = extract.zip ?? items[0]!.to;
      const message = await invoke<string>('game_files_save', { name, zip: !!extract.zip });
      setJob({ kind: 'done', tone: 'success', title: extractDoneText(result.done), message, saved: name });
    } catch (e) {
      setJob({ kind: 'done', tone: 'error', title: T.failed, message: reason(e) });
    } finally {
      await invoke('game_files_clear').catch(() => {});
    }
  };
  /** 여럿이면 먼저 묻고, 하나면 바로 */
  const start = async (extract: GameFilesExtract) => {
    if (!extract.zip) return run(extract);
    setJob({ kind: 'ask', extract, ...extractConfirm(extract, await invoke<string>('game_files_output')) });
  };
  const go = (to: string) => {
    setFolder(to);
    setQuery('');
  };
  const { parent, data, all } = screen;

  return (
    <main ref={root} className="game-files">
      <div className="toolbar">
        {parent !== undefined && <button onClick={() => go(parent)}>← {T.up}</button>}
        <h2>{screen.title}</h2>
        <span className="spacer" />
        <button disabled={busy} onClick={() => setAttempt((n) => n + 1)}>{T.refresh}</button>
      </div>
      <input key={folder} autoFocus autoComplete="off" spellCheck={false} placeholder={T.placeholder} value={query} onChange={(e) => setQuery(e.target.value)} />
      {job && (
        <div className={`update-banner ${job.kind === 'done' ? job.tone : ''}`} role="status">
          <b>{job.title}</b>
          {job.message && <span className="muted">{job.message}</span>}
          {job.kind === 'run' && <progress value={job.ratio} />}
          <span className="spacer" />
          {job.kind === 'ask' && <button className="primary" autoFocus onClick={() => run(job.extract)}>{T.confirm}</button>}
          {job.kind === 'run' && job.cancel && <button onClick={job.cancel}>{T.cancel}</button>}
          {job.kind === 'done' && job.saved && <button className="primary" onClick={() => invoke('game_files_reveal', { name: job.saved }).catch((e) => setJob({ kind: 'done', tone: 'error', title: T.failed, message: reason(e) }))}>{T.showResult}</button>}
          {job.kind !== 'run' && <button onClick={() => setJob(undefined)}>닫기</button>}
        </div>
      )}
      {data && ('error' in data ? <p className="err">{data.title}: {data.error}</p> : <button className="primary" disabled={busy} onClick={() => start(data)}>{data.title} ({data.detail})</button>)}
      {all && <button disabled={busy} onClick={() => start(all)}>{all.title} ({all.detail})</button>}
      {screen.folders.length > 0 && <h3>{T.folders}</h3>}
      {screen.folders.map((f) => (
        <div key={f.path} className="entry">
          <button onClick={() => go(f.path)}><b>{f.name}/</b><span className="muted">{f.count}</span></button>
          <button disabled={busy} onClick={() => start(folderExtract(game.list, f.path))}>{T.extractFolder}</button>
        </div>
      ))}
      {screen.files.length > 0 ? <h3>{screen.filesTitle}{screen.more && ` · ${screen.more}`}</h3> : query && <p className="muted">{T.empty}. {T.emptyHint}</p>}
      {screen.files.map((f) => (
        <div key={f.file} className="entry">
          <span className="name"><b>{f.name}</b>{f.where && <span className="muted">{f.where}</span>}<span className="muted size">{f.size}</span></span>
          <button disabled={busy} onClick={() => start(fileExtract(game.list, f.file))}>{T.extractFile}</button>
        </div>
      ))}
    </main>
  );
}
