import { z } from 'zod';
import { latestReleaseUrl, parseGithubRelease, UPDATE_REPOSITORY, type ReleaseInfo } from './release';
import { isNewerVersion } from './version';

const HOUR = 60 * 60 * 1000;
/** 확인에 성공하면 다음 확인까지 */
export const CHECK_INTERVAL = 24 * HOUR;
/** 확인에 실패했거나 설치 파일이 아직 안 올라왔으면 */
export const RETRY_INTERVAL = HOUR;

/** 앱이 저장해 두는 업데이트 상태 */
export interface UpdateState {
  /** 다음에 GitHub 에 물어볼 시각 (ms) */
  nextCheckAt?: number;
  /** "이 버전 건너뛰기" 한 버전 */
  skippedVersion?: string;
  /** 마지막으로 확인한 릴리스 — 다음 확인 전에 앱을 다시 열어도 알릴 수 있게 */
  latest?: ReleaseInfo;
}

/**
 * - restarting: 설치가 시작됐고 앱이 스스로 다시 켜진다
 * - needs-user-confirm: 받아 두었고, 사용자가 확인해야 설치가 끝난다
 */
export type InstallResult = 'restarting' | 'needs-user-confirm';

/** 실행 환경별로 주입하는 구현 (RuleStore 와 같은 방식) */
export interface UpdateHost {
  currentVersion: string;
  /** GET 으로 JSON 받기. 응답이 정상이 아니면 던진다 */
  fetchJson(url: string): Promise<unknown>;
  /** 저장해 둔 글자 그대로 (없거나 깨졌어도 됨 — 해석·검증은 core 가 한다). 저장소를 못 읽을 때만 던진다 */
  loadState(): Promise<string | null | undefined>;
  /** 이 글자를 그대로 저장 */
  saveState(text: string): Promise<void>;
  /** 이 앱이 설치할 수 있는 파일이 릴리스에 있는지 */
  canInstall(release: ReleaseInfo): boolean;
  /** 받아서 설치. onProgress = 받은 비율 0~1 (크기를 모르면 안 부름) */
  install(release: ReleaseInfo, onProgress?: (ratio: number) => void): Promise<InstallResult>;
}

const stateSchema = z.object({
  nextCheckAt: z.number().optional().catch(undefined),
  skippedVersion: z.string().optional().catch(undefined),
  latest: z
    .object({ version: z.string(), assets: z.array(z.object({ name: z.string(), url: z.string(), sha256: z.string().optional() })) })
    .optional()
    .catch(undefined),
});

/** 저장된 글자 → 상태. 깨졌으면 빈 상태 (다시 확인하면서 새로 저장된다) */
function parseState(text: string | null | undefined): UpdateState {
  try {
    return stateSchema.parse(JSON.parse(text ?? '{}'));
  } catch {
    return {};
  }
}

const loadState = async (host: UpdateHost): Promise<UpdateState> => parseState(await host.loadState());
const saveState = (host: UpdateHost, state: UpdateState) => host.saveState(JSON.stringify(state));

/** 물어볼 때가 됐는지. 너무 먼 미래면 시계가 바뀐 것으로 보고 다시 묻는다 */
const isDue = ({ nextCheckAt }: UpdateState, now: number) => nextCheckAt === undefined || now >= nextCheckAt || nextCheckAt - now > CHECK_INTERVAL;

/** GitHub 에 물어보고 결과를 저장한다. ok = 응답을 받았는지 */
async function refresh(host: UpdateHost, state: UpdateState, now: number, repository: string): Promise<{ ok: boolean; state: UpdateState }> {
  let result: { ok: boolean; state: UpdateState };
  try {
    const latest = parseGithubRelease(await host.fetchJson(latestReleaseUrl(repository)));
    result = { ok: true, state: { ...state, latest, nextCheckAt: now + (host.canInstall(latest) ? CHECK_INTERVAL : RETRY_INTERVAL) } };
  } catch {
    // 오프라인, 릴리스 없음(404), 요청 제한 등
    result = { ok: false, state: { ...state, nextCheckAt: now + RETRY_INTERVAL } };
  }
  await saveState(host, result.state).catch(() => {});
  return result;
}

/**
 * 알릴 새 버전이 있으면 그 릴리스, 없으면 null.
 * 실패해도 던지지 않는다 — 업데이트 확인이 앱 사용을 방해하지 않게
 */
export async function checkForUpdate(host: UpdateHost, { now = Date.now(), repository = UPDATE_REPOSITORY } = {}): Promise<ReleaseInfo | null> {
  if (!repository) return null;
  try {
    let state = await loadState(host);
    if (isDue(state, now)) ({ state } = await refresh(host, state, now, repository));
    const { latest, skippedVersion } = state;
    return latest && isNewerVersion(latest.version, host.currentVersion) && latest.version !== skippedVersion && host.canInstall(latest) ? latest : null;
  } catch {
    return null;
  }
}

/** '업데이트 확인'을 직접 눌렀을 때의 결과 */
export type UpdateCheckResult =
  | { kind: 'available'; release: ReleaseInfo }
  /** 새 버전은 나왔지만 이 앱의 설치 파일이 아직 안 올라옴 */
  | { kind: 'preparing'; release: ReleaseInfo }
  | { kind: 'latest' }
  | { kind: 'failed' };

/** 사용자가 직접 누른 확인: 확인 주기와 건너뛴 버전을 따지지 않고 지금 묻고, 새 버전이 없거나 실패해도 결과를 알려 준다 */
export async function checkForUpdateNow(host: UpdateHost, { now = Date.now(), repository = UPDATE_REPOSITORY } = {}): Promise<UpdateCheckResult> {
  if (!repository) return { kind: 'failed' };
  const { ok, state } = await refresh(host, await loadState(host).catch(() => ({})), now, repository);
  if (!ok || !state.latest) return { kind: 'failed' };
  if (!isNewerVersion(state.latest.version, host.currentVersion)) return { kind: 'latest' };
  return { kind: host.canInstall(state.latest) ? 'available' : 'preparing', release: state.latest };
}

/** 이 버전은 더 알리지 않는다 (더 새로운 버전이 나오면 다시 알린다) */
export async function skipUpdate(host: UpdateHost, release: ReleaseInfo): Promise<void> {
  await saveState(host, { ...(await loadState(host)), skippedVersion: release.version });
}
