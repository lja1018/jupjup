import { afterEach, expect, it, vi } from 'vitest';
import { clearUrlState, readUrlParam, writeUrlParam } from './url-state';

/** 브라우저의 주소만 흉내 낸다 */
function openAt(href: string) {
  const location = { href, get search() { return new URL(this.href).search; } };
  const replaceState = vi.fn((_state: unknown, _title: string, url: URL) => void (location.href = url.href));
  vi.stubGlobal('location', location);
  vi.stubGlobal('history', { state: null, replaceState });
  return { location, replaceState };
}
afterEach(() => vi.unstubAllGlobals());

it('검색어·탭을 읽고, 없으면 빈 글자', () => {
  openAt('http://localhost:5173/?q=%EB%A7%A4%EC%A7%81+%EB%AA%A8%EB%84%88%ED%81%AC');
  expect(readUrlParam('q')).toBe('매직 모너크');
  expect(readUrlParam('tab')).toBe('');
});

it('물음표 뒤만 바꾸고 경로·해시는 그대로, 같은 값이면 주소를 건드리지 않는다', () => {
  const { location, replaceState } = openAt('https://example.com/jupjup/?tab=fcr#a');
  writeUrlParam('q', '죽숨');
  expect(readUrlParam('q')).toBe('죽숨');
  expect(new URL(location.href)).toMatchObject({ pathname: '/jupjup/', hash: '#a' });
  writeUrlParam('q', '죽숨');
  expect(replaceState).toHaveBeenCalledTimes(1);
});

it('처음 화면으로: 검색어와 탭만 지운다', () => {
  const { location } = openAt('https://example.com/jupjup/?q=a&tab=fcr&other=1#a');
  clearUrlState();
  expect(location.href).toBe('https://example.com/jupjup/?other=1#a');
});
