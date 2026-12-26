/** items 를 한 번에 size 개씩 처리. stop() 이 참이면 새로 시작하지 않는다. 하나가 던지면 나머지도 멈추고 던진다 */
export async function pool<T>(items: readonly T[], size: number, run: (item: T, i: number) => Promise<void>, stop: () => boolean = () => false): Promise<void> {
  let next = 0;
  let failed = false;
  const worker = async () => {
    while (next < items.length && !failed && !stop()) {
      const i = next++;
      try {
        await run(items[i]!, i);
      } catch (e) {
        failed = true;
        throw e;
      }
    }
  };
  await Promise.all(Array.from({ length: Math.min(size, items.length) }, worker));
}
