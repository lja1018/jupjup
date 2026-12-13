// `tauri build` (Windows) 결과를 릴리스에 올릴 모양으로 정리한다: node scripts/windows-release.mjs <출력 폴더>
//   jupjup_<버전>_x64-setup.exe  설치 파일. GitHub 가 첨부 파일 이름의 한글을 바꿀 수 있어 영문으로
//   latest.json                  데스크톱 앱의 업데이터가 읽는 파일 (버전·설치 파일 주소·서명)
import { createHash, createPublicKey, verify } from 'node:crypto';
import { copyFileSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = process.argv[2];
if (!out) throw new Error('사용법: node scripts/windows-release.mjs <출력 폴더>');

const root = fileURLToPath(new URL('..', import.meta.url));
const json = (path) => JSON.parse(readFileSync(join(root, path), 'utf8'));
const { version } = json('package.json');
const { repository } = json('packages/core/src/update/source.json');
const { pubkey } = json('apps/desktop/src-tauri/tauri.windows.conf.json').plugins.updater;

const nsis = join(root, 'apps/desktop/src-tauri/target/release/bundle/nsis');
const installers = readdirSync(nsis).filter((name) => name.endsWith(`_${version}_x64-setup.exe`));
if (installers.length !== 1) throw new Error(`설치 파일이 하나여야 합니다: ${installers.join(', ') || '없음'}`);
const installer = join(nsis, installers[0]);
const signature = readFileSync(`${installer}.sig`, 'utf8').trim();

/**
 * 앱에 들어간 공개 키로 확인되는 서명인지 (minisign 형식: 알고리즘 2 + 키 번호 8 + 값).
 * 개인 키가 공개 키와 짝이 아니어도 빌드는 될 수 있는데, 그대로 배포하면 설치된 앱이 업데이트를 못 받는다
 */
function signedWithAppKey() {
  const payload = (text) => Buffer.from(Buffer.from(text, 'base64').toString('utf8').split('\n')[1], 'base64');
  const key = createPublicKey({ key: { kty: 'OKP', crv: 'Ed25519', x: payload(pubkey).subarray(10).toString('base64url') }, format: 'jwk' });
  const hash = createHash('blake2b512').update(readFileSync(installer)).digest();
  return verify(null, hash, key, payload(signature).subarray(10));
}
if (!signedWithAppKey()) throw new Error('설치 파일의 서명이 tauri.windows.conf.json 의 공개 키와 맞지 않습니다');

const name = `jupjup_${version}_x64-setup.exe`;
mkdirSync(out, { recursive: true });
copyFileSync(installer, join(out, name));
writeFileSync(
  join(out, 'latest.json'),
  `${JSON.stringify(
    {
      version,
      pub_date: new Date().toISOString(),
      platforms: { 'windows-x86_64': { signature, url: `https://github.com/${repository}/releases/download/v${version}/${name}` } },
    },
    null,
    2,
  )}\n`,
);
console.log(`${out}: ${name}, latest.json`);
