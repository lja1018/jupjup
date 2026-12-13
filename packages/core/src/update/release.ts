import { z } from 'zod';
import source from './source.json';

/**
 * 업데이트를 받을 GitHub 저장소 "계정/이름". 설정은 source.json 한 곳 (Tauri 쪽 Rust 도 같은 파일을 읽는다).
 * 비어 있으면 업데이트 확인을 하지 않는다
 */
export const UPDATE_REPOSITORY: string = source.repository;

export interface ReleaseAsset {
  name: string;
  url: string;
  /** GitHub 가 계산한 파일 해시 (16진수). 없을 수 있음 */
  sha256?: string;
}

export interface ReleaseInfo {
  /** 앞의 v 를 뗀 버전 ("0.2.0") */
  version: string;
  assets: ReleaseAsset[];
}

/** 가장 최근 정식 릴리스 (초안·시험판 제외) */
export const latestReleaseUrl = (repository: string) => `https://api.github.com/repos/${repository}/releases/latest`;

const githubRelease = z.object({
  tag_name: z.string(),
  assets: z.array(z.object({ name: z.string(), browser_download_url: z.string(), digest: z.string().nullish() })),
});

/**
 * GitHub 릴리스에 올린 파일의 주소. 저장소 이름은 따지지 않는다 — 저장소 이름·계정을 바꾸면 GitHub 가 옛 주소의 요청을 새 저장소로 넘기고,
 * 응답의 파일 주소는 새 이름이라 이미 설치된 앱이 업데이트를 못 받게 된다
 */
const RELEASE_FILE = /^https:\/\/github\.com\/[\w.-]+\/[\w.-]+\/releases\/download\//;

/** GitHub 릴리스 응답 → ReleaseInfo. 릴리스에 올린 파일이 아닌 주소는 버린다 */
export function parseGithubRelease(json: unknown): ReleaseInfo {
  const r = githubRelease.parse(json);
  return {
    version: r.tag_name.replace(/^v/, ''),
    assets: r.assets
      .filter((a) => RELEASE_FILE.test(a.browser_download_url))
      .map((a) => {
        const sha256 = /^sha256:([0-9a-f]{64})$/i.exec(a.digest ?? '')?.[1]?.toLowerCase();
        return { name: a.name, url: a.browser_download_url, ...(sha256 ? { sha256 } : {}) };
      }),
  };
}
