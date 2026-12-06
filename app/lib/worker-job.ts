import { useEffect, useEffectEvent, useRef, useState } from "react";

type Done<Job, Result> = { job: Job; result: Result };

export function useWorkerJob<Job, Result>(create: () => Worker, job: Job | null, delay: number) {
  const [done, setDone] = useState<Done<Job, Result> | null>(null);
  const worker = useRef<Worker | null>(null);
  const sent = useRef<Job | null>(null);

  const run = useEffectEvent((current: Job) => {
    if (sent.current !== null) {
      worker.current?.terminate();
      worker.current = null;
    }
    if (!worker.current) {
      const created = create();
      created.onmessage = ({ data }: MessageEvent<Result>) => {
        if (sent.current !== null) setDone({ job: sent.current, result: data });
        sent.current = null;
      };
      worker.current = created;
    }
    sent.current = current;
    worker.current.postMessage(current);
  });

  useEffect(
    () => () => {
      worker.current?.terminate();
      worker.current = null;
      sent.current = null;
    },
    [],
  );

  useEffect(() => {
    if (job === null) return;
    const timer = setTimeout(() => run(job), delay);
    return () => clearTimeout(timer);
  }, [job, delay]);

  return done;
}
