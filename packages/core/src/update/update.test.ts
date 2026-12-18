import { describe, expect, it, vi } from 'vitest';
import { parseGithubRelease, type ReleaseInfo } from './release';
import { CHECK_INTERVAL, checkForUpdate, checkForUpdateNow, RETRY_INTERVAL, skipUpdate, type UpdateHost } from './update';
import { isNewerVersion } from './version';

const repository = 'owner/repo';
const NOW = 1_800_000_000_000;
const asset = (version: string, name = 'app.zip') => ({
  name,
  browser_download_url: `https://github.com/${repository}/releases/download/v${version}/${name}`,
  digest: `sha256:${'a'.repeat(64)}`,
});
const release = (version: string, assets = [asset(version)]) => ({ tag_name: `v${version}`, assets });

function setup(json: unknown, over: Partial<UpdateHost> = {}) {
  const store: { state: string | undefined } = { state: undefined };
  const fetchJson = vi.fn(async (_url: string) => {
    if (json instanceof Error) throw json;
    return json;
  });
  const host: UpdateHost = {
    currentVersion: '0.1.0',
    fetchJson,
    loadState: async () => store.state,
    saveState: async (text: string) => void (store.state = text),
    canInstall: (r: ReleaseInfo) => r.assets.some((a) => a.name === 'app.zip'),
    install: async () => 'restarting',
    ...over,
  };
  return { host, store, fetchJson, check: (now = NOW) => checkForUpdate(host, { now, repository }) };
}

describe('버전 비교', () => {
  it.each([
    ['0.2.0', '0.1.0'], ['v0.10.0', '0.9.9'], ['1.0.0', '1.0.0-beta.2'], ['1.0.0-beta.10', '1.0.0-beta.2'], ['1.0.0-beta', '1.0.0-1'], ['1.0.0-beta.1', '1.0.0-beta'],
  ])('%s 가 %s 보다 새 버전', (a, b) => {
    expect(isNewerVersion(a, b)).toBe(true);
    expect(isNewerVersion(b, a)).toBe(false);
  });
  it('같은 버전·버전이 아닌 글자는 새 버전이 아니다', () => {
    expect(isNewerVersion('v0.1.0', '0.1.0+build')).toBe(false);
    expect(isNewerVersion('latest', '0.1.0')).toBe(false);
    expect(isNewerVersion('0.2', '0.1.0')).toBe(false);
  });
});

describe('릴리스 읽기', () => {
  it('다른 곳을 가리키는 파일 주소는 버린다', () => {
    const r = parseGithubRelease(release('0.2.0', [asset('0.2.0'), { ...asset('0.2.0'), browser_download_url: 'https://example.com/app.zip' }]));
    expect(r).toEqual({ version: '0.2.0', assets: [{ name: 'app.zip', url: `https://github.com/${repository}/releases/download/v0.2.0/app.zip`, sha256: 'a'.repeat(64) }] });
  });
});

describe('업데이트 확인', () => {
  it('저장소 이름이 바뀌어도 (파일 주소가 새 이름) 알린다', async () => {
    const moved = { ...asset('0.2.0'), browser_download_url: 'https://github.com/new-owner/new-name/releases/download/v0.2.0/app.zip' };
    expect((await setup(release('0.2.0', [moved])).check())?.assets[0]?.url).toContain('new-owner/new-name');
  });

  it('저장소 주소가 비어 있으면 묻지 않는다', async () => {
    const { host, fetchJson } = setup(release('0.2.0'));
    expect(await checkForUpdate(host, { repository: '' })).toBeNull();
    expect(fetchJson).not.toHaveBeenCalled();
  });

  it('새 버전이면 알리고, 같은 버전이면 알리지 않는다', async () => {
    expect((await setup(release('0.2.0')).check())?.version).toBe('0.2.0');
    expect(await setup(release('0.1.0')).check()).toBeNull();
  });

  it('하루에 한 번만 묻고, 그 사이에는 기억한 릴리스로 알린다', async () => {
    const { fetchJson, check } = setup(release('0.2.0'));
    await check();
    expect((await check(NOW + CHECK_INTERVAL - 1))?.version).toBe('0.2.0');
    expect(fetchJson).toHaveBeenCalledTimes(1);
    await check(NOW + CHECK_INTERVAL);
    expect(fetchJson).toHaveBeenCalledTimes(2);
  });

  it('업데이트한 뒤에는 기억한 릴리스를 다시 알리지 않는다', async () => {
    const { host, check } = setup(release('0.2.0'));
    await check();
    host.currentVersion = '0.2.0';
    expect(await check(NOW + 1)).toBeNull();
  });

  it('건너뛴 버전은 알리지 않고, 더 새 버전은 알린다', async () => {
    const { host, fetchJson, check } = setup(release('0.2.0'));
    await skipUpdate(host, (await check())!);
    expect(await check(NOW + 1)).toBeNull();
    fetchJson.mockResolvedValue(release('0.3.0'));
    expect((await check(NOW + CHECK_INTERVAL))?.version).toBe('0.3.0');
  });

  it('실패하면 조용히 넘어가고 한 시간 뒤 다시 묻는다', async () => {
    const { fetchJson, check } = setup(new Error('offline'));
    expect(await check()).toBeNull();
    await check(NOW + RETRY_INTERVAL - 1);
    expect(fetchJson).toHaveBeenCalledTimes(1);
    await check(NOW + RETRY_INTERVAL);
    expect(fetchJson).toHaveBeenCalledTimes(2);
  });

  it('이 앱의 설치 파일이 아직 없으면 알리지 않고 한 시간 뒤 다시 묻는다', async () => {
    const { fetchJson, check } = setup(release('0.2.0', [asset('0.2.0', 'other.zip')]));
    expect(await check()).toBeNull();
    fetchJson.mockResolvedValue(release('0.2.0'));
    expect((await check(NOW + RETRY_INTERVAL))?.version).toBe('0.2.0');
  });

  it('상태가 깨졌거나 시계가 뒤로 가도 다시 묻고, 저장·읽기가 실패해도 던지지 않는다', async () => {
    const broken = setup(release('0.2.0'));
    for (const state of ['x', { nextCheckAt: 'soon', latest: 1 }, { nextCheckAt: NOW + CHECK_INTERVAL * 10 }]) {
      broken.store.state = JSON.stringify(state);
      expect((await broken.check())?.version).toBe('0.2.0');
    }
    const fail = async () => { throw new Error('disk'); };
    expect((await setup(release('0.2.0'), { saveState: fail }).check())?.version).toBe('0.2.0');
    expect(await setup(release('0.2.0'), { loadState: fail }).check()).toBeNull();
  });
});

describe('저장된 상태가 깨진 JSON 일 때', () => {
  const BROKEN = ['', 'x', '{"nextCheckAt":18', '[object Object]', 'null', '[]'];

  it.each(BROKEN)('%j: 다시 묻고, 새로 저장해서 다음부터는 주기를 지킨다', async (text) => {
    const { store, fetchJson, check } = setup(release('0.2.0'));
    store.state = text;
    expect((await check())?.version).toBe('0.2.0');
    expect((await check(NOW + 1))?.version).toBe('0.2.0');
    expect(fetchJson).toHaveBeenCalledTimes(1);
  });

  it.each(BROKEN)('%j: 건너뛰기가 던지지 않고 기억된다', async (text) => {
    const { host, store, check } = setup(release('0.2.0'));
    store.state = text;
    await skipUpdate(host, parseGithubRelease(release('0.2.0')));
    expect(await check()).toBeNull();
  });
});

describe('직접 누른 업데이트 확인', () => {
  const now = (host: UpdateHost, at = NOW) => checkForUpdateNow(host, { now: at, repository });

  it('확인 주기 안이어도 바로 묻고, 건너뛴 버전도 보여 준다', async () => {
    const { host, fetchJson, check } = setup(release('0.2.0'));
    await skipUpdate(host, (await check())!);
    expect(await now(host, NOW + 1)).toMatchObject({ kind: 'available', release: { version: '0.2.0' } });
    expect(fetchJson).toHaveBeenCalledTimes(2);
    // 자동 알림은 계속 건너뛴다
    expect(await check(NOW + 2)).toBeNull();
  });

  it('최신 버전·설치 파일 준비 중·실패를 구분한다', async () => {
    expect(await now(setup(release('0.1.0')).host)).toEqual({ kind: 'latest' });
    expect(await now(setup(release('0.2.0', [])).host)).toMatchObject({ kind: 'preparing', release: { version: '0.2.0' } });
    expect(await now(setup(new Error('offline')).host)).toEqual({ kind: 'failed' });
    expect(await checkForUpdateNow(setup(release('0.2.0')).host, { repository: '' })).toEqual({ kind: 'failed' });
  });

  it('예전에 본 릴리스가 있어도 이번 확인이 실패하면 실패로 알린다', async () => {
    const { host, fetchJson, check } = setup(release('0.1.0'));
    await check();
    fetchJson.mockRejectedValue(new Error('offline'));
    expect(await now(host, NOW + 1)).toEqual({ kind: 'failed' });
  });
});
