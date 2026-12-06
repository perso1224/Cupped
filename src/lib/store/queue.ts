// Yazmalar sırayla yapılır (aynı anda iki kayıt birbirini ezmesin). Tüm kalıcı yazmalar bu kuyruktan geçer.
let writeChain: Promise<unknown> = Promise.resolve();
export function enqueue<T>(fn: () => Promise<T>): Promise<T> {
  const run = writeChain.then(fn, fn);
  writeChain = run.catch(() => {});
  return run;
}
