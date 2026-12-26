import { extractItems, jupjupDataItems, type ExtractItem, type ExtractProgress, type ExtractResult, type FileList } from '@jupjup/casc';

/**
 * 게임 파일 화면: 지금 게임 버전의 파일을 찾아 꺼낸다 (CascView 대신). 여러 개는 zip 하나로, 미리보기는 두지 않는다 (사용자 결정 2026-12-26).
 * 꺼낸 데이터는 앱의 감정 결과에 반영하지 않는다 — 게임 데이터를 갱신해 새 앱 버전으로 내보내는 재료 (사용자 결정 2026-12-26)
 */
export const GAME_FILES_TEXT = {
  title: '게임 파일',
  placeholder: '파일 이름 (예: weapons.txt, excel json)',
  loading: '게임 파일 목록 받는 중',
  loadFailed: '게임 파일 목록을 받지 못했습니다',
  retry: '다시 시도',
  refresh: '목록 다시 받기',
  up: '위 폴더로',
  openFolder: '폴더 열기',
  extractFile: '이 파일 꺼내기',
  extractFolder: '이 폴더 꺼내기',
  data: '줍줍 데이터 한 번에 꺼내기',
  folders: '폴더',
  files: '파일',
  results: '검색 결과',
  empty: '맞는 파일이 없습니다',
  emptyHint: '파일 이름은 영문입니다. 띄어 쓴 낱말이 모두 들어간 파일을 찾습니다',
  cancel: '그만두기',
  confirm: '꺼내기',
  showResult: '저장한 곳 열기',
  zipping: 'zip 으로 묶는 중',
  failed: '꺼내지 못했습니다',
  busy: '다른 파일을 꺼내는 중입니다',
} as const;

/** 한 번에 그리는 줄 수. 나머지는 낱말을 더 써서 좁힌다 (꺼내기는 전부) */
const ROW_LIMIT = 200;

const count = (n: number) => `${n.toLocaleString('en-US')}개`;

export function fileSizeText(bytes: number): string {
  if (bytes < 1000) return `${bytes}B`;
  const units = ['KB', 'MB', 'GB'];
  let n = bytes / 1000;
  let i = 0;
  for (; n >= 999.5 && i < units.length - 1; i++) n /= 1000;
  return `${n < 9.95 ? n.toFixed(1) : Math.round(n)}${units[i]}`;
}

export interface GameFolderRow {
  path: string;
  name: string;
  count: string;
}

export interface GameFileRow {
  file: number;
  name: string;
  /** 검색 결과일 때 파일이 있는 폴더 */
  where?: string;
  size: string;
}

/** 꺼내기 하나 (누르면 plan() 으로 목록을 만든다) */
export interface GameFilesExtract {
  title: string;
  detail: string;
  /** 묶을 zip 이름. 없으면 파일 하나를 그대로 저장 */
  zip?: string;
  plan: () => ExtractItem[];
}

export interface GameFilesScreen {
  /** 지금 보고 있는 곳 */
  title: string;
  /** 위 폴더 (맨 위면 없음) */
  parent?: string;
  /** 줍줍 데이터 한 번에 꺼내기 (맨 위 화면에서만). 게임 구조가 바뀌어 할 수 없으면 error */
  data?: GameFilesExtract | { title: string; error: string };
  folders: GameFolderRow[];
  files: GameFileRow[];
  filesTitle: string;
  /** 다 보여 주지 못했을 때 */
  more?: string;
  /** 검색 결과 전체, 검색어가 없으면 지금 폴더 전체 (맨 위 화면에는 없음 — 58GB) */
  all?: GameFilesExtract;
}

const nameOf = (path: string) => path.slice(path.lastIndexOf('/') + 1);

export function folderExtract(list: FileList, folder: string): GameFilesExtract {
  const [from, to] = list.range(folder);
  const files = Array.from({ length: to - from }, (_, i) => from + i);
  return filesExtract(list, files, GAME_FILES_TEXT.extractFolder, folder);
}

export function fileExtract(list: FileList, file: number): GameFilesExtract {
  return { title: GAME_FILES_TEXT.extractFile, detail: fileSizeText(list.size[file]!), plan: () => extractItems(list, [file]) };
}

/** 폴더·검색어 → `3.4.95032-data-global-excel.zip` */
const zipName = (list: FileList, label: string) => `${[list.meta.name, ...(label.toLowerCase().match(/[a-z0-9_]+/g) ?? [])].join('-').slice(0, 120)}.zip`;

function filesExtract(list: FileList, files: number[], title: string, label: string): GameFilesExtract {
  return { title, detail: `${count(files.length)} · ${fileSizeText(list.totalSize(files))}`, zip: zipName(list, label), plan: () => extractItems(list, files) };
}

function dataExtract(list: FileList): GameFilesScreen['data'] {
  const title = GAME_FILES_TEXT.data;
  try {
    const items = jupjupDataItems(list);
    return { title, detail: `${count(items.length)} · ${fileSizeText(list.totalSize(items.map((x) => x.file)))}`, zip: `jupjup-data-${list.meta.name}.zip`, plan: () => items };
  } catch (e) {
    return { title, error: e instanceof Error ? e.message : String(e) };
  }
}

/** folder = '' 또는 '/' 로 끝나는 경로. 검색은 그 폴더 안에서만 */
export function gameFilesScreen(list: FileList, { folder, query }: { folder: string; query: string }): GameFilesScreen {
  const parent = folder && folder.slice(0, folder.lastIndexOf('/', folder.length - 2) + 1);
  const base = { title: `${list.meta.name}${folder ? ` · ${folder}` : ''}`, ...(folder ? { parent } : {}) };
  const row = (file: number, searching: boolean): GameFileRow => {
    const path = list.path(file);
    const name = nameOf(path);
    return { file, name, ...(searching ? { where: path.slice(folder.length, -name.length) } : {}), size: fileSizeText(list.size[file]!) };
  };
  const more = (n: number) => (n > ROW_LIMIT ? { more: `${count(n)} 중 ${ROW_LIMIT}개만 보입니다. 낱말을 더 쓰면 좁혀집니다` } : {});

  if (query.trim()) {
    const found = list.search(query, folder);
    return {
      ...base,
      folders: [],
      files: found.slice(0, ROW_LIMIT).map((i) => row(i, true)),
      filesTitle: `${GAME_FILES_TEXT.results} ${count(found.length)}`,
      ...more(found.length),
      ...(found.length > 1 ? { all: filesExtract(list, found, `검색 결과 ${count(found.length)} 모두 꺼내기`, `${folder} ${query}`) } : {}),
    };
  }
  const { folders, files } = list.children(folder);
  return {
    ...base,
    ...(folder ? { all: folderExtract(list, folder) } : { data: dataExtract(list) }),
    folders: folders.map((f) => ({ path: f.path, name: f.name, count: count(f.count) })),
    files: files.slice(0, ROW_LIMIT).map((i) => row(i, false)),
    filesTitle: `${GAME_FILES_TEXT.files} ${count(files.length)}`,
    ...more(files.length),
  };
}

/** 여럿을 꺼내기 전에 묻는 말 */
export function extractConfirm(extract: GameFilesExtract, destination: string): { title: string; message: string } {
  return { title: `${extract.detail}를 꺼낼까요?`, message: `${destination} 에 ${extract.zip} 으로 저장합니다. 같은 이름의 파일이 있으면 바뀝니다.` };
}

export const extractProgressText = (p: ExtractProgress) => ({ title: `꺼내는 중 ${Math.floor(p.ratio * 100)}%`, message: `${p.done.toLocaleString('en-US')} / ${count(p.total)}` });

/** 다 꺼냈을 때만 저장한다 — 몇 개 빠진 zip 으로 데이터를 만들지 않게. 다 꺼냈으면 undefined */
export function extractProblem({ failed, cancelled }: ExtractResult): { title: string; message: string } | undefined {
  if (failed[0]) return { title: `${count(failed.length)}를 꺼내지 못해 저장하지 않았습니다`, message: `${nameOf(failed[0].path)}: ${failed[0].reason}` };
  return cancelled ? { title: '그만뒀습니다', message: '저장한 것은 없습니다' } : undefined;
}

export const extractDoneText = (done: number) => `${count(done)}를 꺼냈습니다`;
