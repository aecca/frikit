import { useEffect, useEffectEvent, useRef, useState } from "react";
import { useBrowserValue, useServiceWorkerSettled } from "./browser";
import { isLowMemoryDevice } from "./memory";
import { VendorDownloadError } from "./vendor";

type ModelProblem = "offline" | "download" | "load";

export type ModelState =
  | { state: "idle" }
  | { state: "downloading"; loaded: number; total: number }
  | { state: "preparing" }
  | { state: "ready" }
  | { state: "failed"; problem: ModelProblem };

type OpenModel<Engine> = (options: {
  signal: AbortSignal;
  onProgress: (loaded: number, total: number) => void;
  onPreparing: () => void;
}) => Promise<Engine>;

type Connection = { saveData?: boolean; type?: string };

function downloadsFreely() {
  if (!navigator.onLine || isLowMemoryDevice()) return false;
  const connection = (navigator as Navigator & { connection?: Connection }).connection;
  if (connection?.saveData) return false;
  if (connection?.type) return connection.type === "wifi" || connection.type === "ethernet";
  return matchMedia("(pointer: fine)").matches;
}

export function useModel<Engine extends { close: () => void }>({
  open,
  size,
  needed,
}: {
  open: OpenModel<Engine>;
  size: () => Promise<number>;
  needed: boolean;
}) {
  const [model, setModel] = useState<ModelState>({ state: "idle" });
  const [bytes, setBytes] = useState<number>();
  const [stopped, setStopped] = useState(false);
  const freely = useBrowserValue(downloadsFreely, false);
  const settled = useServiceWorkerSettled();
  const engine = useRef<Engine | undefined>(undefined);
  const loading = useRef<AbortController | undefined>(undefined);
  const wanted = (needed || (freely && settled && !stopped)) && model.state === "idle";

  useEffect(() => {
    let active = true;
    size().then(
      (value) => {
        if (active) setBytes(value);
      },
      () => undefined,
    );
    return () => {
      active = false;
    };
  }, [size]);

  useEffect(
    () => () => {
      loading.current?.abort();
      loading.current = undefined;
      engine.current?.close();
      engine.current = undefined;
    },
    [],
  );

  const prepare = useEffectEvent(async () => {
    const controller = new AbortController();
    loading.current = controller;
    setModel({ state: "downloading", loaded: 0, total: 0 });
    let shown = -1;
    try {
      const opened = await open({
        signal: controller.signal,
        onProgress: (loaded, total) => {
          const step = total > 0 ? Math.floor((loaded / total) * 200) : 0;
          if (step === shown || controller.signal.aborted) return;
          shown = step;
          setModel({ state: "downloading", loaded, total });
        },
        onPreparing: () => {
          if (!controller.signal.aborted) setModel({ state: "preparing" });
        },
      });
      if (controller.signal.aborted) {
        opened.close();
        return;
      }
      engine.current = opened;
      setModel({ state: "ready" });
    } catch (error) {
      if (controller.signal.aborted) return;
      controller.abort();
      const problem = !navigator.onLine ? "offline" : error instanceof VendorDownloadError ? "download" : "load";
      setModel({ state: "failed", problem });
    } finally {
      if (loading.current === controller) loading.current = undefined;
    }
  });

  useEffect(() => {
    if (wanted) void prepare();
  }, [wanted]);

  function stop() {
    loading.current?.abort();
    loading.current = undefined;
    engine.current?.close();
    engine.current = undefined;
    setStopped(true);
    setModel({ state: "idle" });
  }

  return { model, size: bytes, engine, retry: () => setModel({ state: "idle" }), stop };
}
