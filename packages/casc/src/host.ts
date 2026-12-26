/** 실행 환경별로 주입하는 구현 (UpdateHost 와 같은 방식). Raycast = Node, 데스크톱 = Rust */
export interface CascHost {
  /** GET 으로 받기. range 는 [시작, 끝) 바이트. 전체면 200, 범위면 206 이 아니면 던진다 */
  fetch(url: string, range?: readonly [number, number]): Promise<Uint8Array>;
  /** zlib 압축 풀기. size = 풀었을 때 크기 */
  inflate(data: Uint8Array, size: number): Promise<Uint8Array> | Uint8Array;
  /** 파일 목록 캐시 (없으면 undefined) */
  readCache(): Promise<Uint8Array | undefined>;
  writeCache(data: Uint8Array): Promise<void>;
}

/** 꺼낸 파일을 쓰는 곳. path 는 '/' 로 나눈 상대 경로 (safePath() 를 거친 것) */
export interface FileWriter {
  create(path: string): Promise<OutputFile>;
}

/** 다 쓰고 finish() 해야 제 이름으로 보인다. 중간에 그만두면 discard() */
export interface OutputFile {
  write(data: Uint8Array): Promise<void>;
  finish(): Promise<void>;
  discard(): Promise<void>;
}
