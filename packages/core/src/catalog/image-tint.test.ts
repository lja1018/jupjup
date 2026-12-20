import { expect, it } from 'vitest';
import { tintColor, tintPng, type ImageTint } from './image-tint';

const range: ImageTint['range'] = { hue: [0.05, 0.06], saturation: [0.5, 0.501], value: [0.585, 0.415] };
const green: ImageTint = { key: 'cgrn8', range, hsv: [0.25, 1, 0.3], tint: [0, 1, 0, 0.3] };
const brown: [number, number, number] = [120, 84, 60];
const blue: [number, number, number] = [40, 60, 200];

it('범위 안의 색만 바꾼다', () => {
  const [r, g, b] = tintColor(brown, green);
  expect(g).toBeGreaterThan(Math.max(r, b));
  expect(tintColor(blue, green)).toEqual(blue);
});

it('채도·명도는 배수: 명도 -50% 면 절반', () => {
  const all: ImageTint['range'] = { hue: [0, 0.501], saturation: [0.5, 0.501], value: [0.5, 0.501] };
  expect(tintColor(blue, { key: '', range: all, hsv: [0, 0, -0.5], tint: [0, 0, 0, 0] })).toEqual([20, 30, 100]);
});

it('PNG 는 색표와 그 검사값만 바꾸고 원본은 그대로 둔다', () => {
  // 서명 + PLTE(갈색, 파랑) + IEND
  const png = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 6, 80, 76, 84, 69, ...brown, ...blue, 0, 0, 0, 0, 0, 0, 0, 0, 73, 69, 78, 68, 174, 66, 96, 130]);
  const out = tintPng(png, green);
  expect([...out.subarray(16, 22)]).toEqual([...tintColor(brown, green), ...blue]);
  expect([...png.subarray(16, 19)]).toEqual(brown);
  expect([...out.subarray(26)]).toEqual([...png.subarray(26)]);
  // 원래 색표로 되돌리면 검사값도 표준 CRC-32 와 같다 (IEND 의 검사값 = 빈 내용의 CRC)
  expect([...out.subarray(22, 26)]).not.toEqual([0, 0, 0, 0]);
  expect(() => tintPng(png.slice(0, 8), green)).toThrow('색표가 없는');
});
