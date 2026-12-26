import { ascii } from './bytes';

export interface GameVersion {
  /** Battle.net 에 표시되는 버전 (예: 3.4.95032) = packages/data/raw 의 폴더 이름 */
  name: string;
  buildConfig: string;
  cdnConfig: string;
}

const KEY = /^[0-9a-f]{32}$/;

/** `osi/versions` (첫 줄 = 열 이름, `|` 로 나눔) → 북미 지역의 지금 버전 */
export function parseVersions(data: Uint8Array): GameVersion {
  const [head = '', ...lines] = ascii(data).split(/\r?\n/);
  const columns = head.split('|').map((c) => c.split('!')[0]);
  const row = lines.find((l) => l.startsWith('us|'))?.split('|');
  const cell = (name: string) => row?.[columns.indexOf(name)] ?? '';
  const version = { name: cell('VersionsName'), buildConfig: cell('BuildConfig'), cdnConfig: cell('CDNConfig') };
  // 버전은 폴더 이름으로도 쓰므로 모양을 확인한다
  if (!/^\d+(\.\d+)+$/.test(version.name) || !KEY.test(version.buildConfig) || !KEY.test(version.cdnConfig)) throw new Error('게임 버전 정보를 읽을 수 없습니다');
  return version;
}

/** build·cdn config: `이름 = 값 값 …` */
export function parseConfig(data: Uint8Array): Map<string, string[]> {
  const out = new Map<string, string[]>();
  for (const line of ascii(data).split('\n')) {
    const at = line.indexOf(' = ');
    if (at > 0 && !line.startsWith('#')) out.set(line.slice(0, at), line.slice(at + 3).trim().split(' '));
  }
  return out;
}

/** 설정에 꼭 있어야 하는 키(MD5) 목록 */
export function configKeys(config: Map<string, string[]>, name: string): string[] {
  const keys = config.get(name);
  if (!keys?.length || !keys.every((k) => KEY.test(k))) throw new Error(`게임 설정에 ${name} 이 없습니다`);
  return keys;
}
