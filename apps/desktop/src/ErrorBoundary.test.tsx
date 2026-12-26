import type { ReactElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, expect, it, vi } from 'vitest';
import { ErrorBoundary, ErrorScreen } from './ErrorBoundary';

afterEach(() => vi.unstubAllGlobals());

it('오류가 없으면 화면 그대로, 오류가 나면 내용과 다시 시도 버튼', () => {
  expect(renderToStaticMarkup(<ErrorBoundary>본문</ErrorBoundary>)).toBe('본문');
  const html = renderToStaticMarkup(<ErrorScreen message={ErrorBoundary.getDerivedStateFromError(new Error('<깨짐>')).message!} onRetry={() => {}} />);
  expect(html).toContain('role="alert"');
  expect(html).toContain('Error: &lt;깨짐&gt;');
  expect(html).toMatch(/<button[^>]*>다시 시도<\/button>/);
});

it('다시 시도하면 주소의 검색어·탭을 지운 뒤에 다시 그린다', () => {
  const location = { href: 'http://localhost:5173/?q=%EA%B9%A8%EC%A7%90&tab=fcr' };
  vi.stubGlobal('location', location);
  vi.stubGlobal('history', { state: null, replaceState: (_s: unknown, _t: string, url: URL) => void (location.href = url.href) });
  const boundary = new ErrorBoundary({ children: '본문' });
  boundary.state = ErrorBoundary.getDerivedStateFromError(new Error('깨짐'));
  const hrefs: string[] = [];
  boundary.setState = (next) => {
    hrefs.push(location.href);
    Object.assign(boundary.state, next);
  };
  const shown = boundary.render() as ReactElement<{ message: string; onRetry: () => void }>;
  expect(shown.props.message).toBe('Error: 깨짐');
  shown.props.onRetry();
  expect(hrefs).toEqual(['http://localhost:5173/']);
  expect(boundary.render()).toBe('본문');
});
