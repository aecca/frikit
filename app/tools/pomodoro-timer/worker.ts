let timer: ReturnType<typeof setInterval> | undefined;

self.addEventListener("message", ({ data }: MessageEvent<number>) => {
  clearInterval(timer);
  timer = data > 0 ? setInterval(() => self.postMessage(0), data) : undefined;
});
