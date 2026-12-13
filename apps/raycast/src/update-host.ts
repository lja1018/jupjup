import { basename, dirname, join } from 'node:path';
import { Clipboard, confirmAlert, environment, LocalStorage, open } from '@raycast/api';
import type { ReleaseInfo, UpdateHost } from '@jupjup/core';
import { pickFolderGuide } from '@jupjup/ui-core';
import { version } from '../../../package.json';
import { REPO_PATH } from './build.generated';
import { downloadExtension } from './unpack';

const STATE_KEY = 'update.state';
/** Raycast 기본 명령 "Import Extension" (폴더 선택 창). 공개판 Raycast 는 .rayext 파일을 직접 가져오지 못해서 푼 폴더를 고르게 한다 */
const IMPORT_EXTENSION = 'raycast://extensions/raycast/developer/import-extension';

const bundle = (release: ReleaseInfo) => release.assets.find((a) => a.name.endsWith('.rayext'));

/** Raycast 업데이트 구현. 개발 빌드면 null */
export const updateHost: UpdateHost | null = REPO_PATH
  ? null
  : {
      currentVersion: version,
      async fetchJson(url) {
        const res = await fetch(url, { headers: { Accept: 'application/vnd.github+json' }, signal: AbortSignal.timeout(10_000) });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return res.json();
      },
      loadState: async () => JSON.parse((await LocalStorage.getItem<string>(STATE_KEY)) ?? 'null') as unknown,
      saveState: (state) => LocalStorage.setItem(STATE_KEY, JSON.stringify(state)),
      canInstall: (release) => !!bundle(release),
      async install(release, onProgress) {
        const folder = await downloadExtension(bundle(release)!, {
          dir: join(environment.supportPath, 'update'),
          version: release.version,
          extensionName: environment.extensionName,
          onProgress,
        });
        // 상위 폴더를 복사한다 — folder 를 붙여넣으면 선택 창이 그 안으로 들어가서 정작 folder 를 고를 수 없다
        await Clipboard.copy(dirname(folder));
        const guide = pickFolderGuide(process.platform === 'win32' ? 'windows' : 'macos', basename(folder));
        const go = await confirmAlert({ title: guide.title, message: guide.message, primaryAction: { title: guide.confirm } });
        if (go) await open(IMPORT_EXTENSION);
        return 'needs-user-confirm';
      },
    };
