import { Component, createContext, lazy, Suspense, use, useEffect, useMemo, type ComponentType, type LazyExoticComponent, type ReactNode } from "react";
import { Button } from "~/components/ui/button";
import { useLang, useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { type AgentTool, agentReady, registerAgentTools } from "~/lib/agent";
import type { Lang } from "~/lib/paths";
import type { ToolId, ToolInfo } from "~/lib/types";

type ToolUi = ComponentType<{ lang: Lang }>;

const loaders = import.meta.glob<{ default: ToolUi }>("../tools/*/ui.tsx");
const loaded = new Map<ToolId, LazyExoticComponent<ToolUi>>();
const agents = import.meta.glob<{ agentTools: (lang: Lang, messages: Messages) => AgentTool[] }>("../tools/*/agent.ts");

function toolUi(id: ToolId) {
  const cached = loaded.get(id);
  if (cached) return cached;
  const load = loaders[`../tools/${id}/ui.tsx`];
  if (!load) throw new Error(`Missing UI for tool ${id}`);
  const component = lazy(load);
  loaded.set(id, component);
  return component;
}

function Failure() {
  const t = useMessages().app;
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return (
    <div role="alert" className="grid max-w-xl justify-items-start gap-4 py-6">
      <p className="text-pretty">{offline ? `${t.offline}. ${t.offlineHint}` : t.toolFailed}</p>
      <Button variant="outline" onClick={() => window.location.reload()}>
        {t.retry}
      </Button>
    </div>
  );
}

class LoadFailure extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? <Failure /> : this.props.children;
  }
}

type ToolPage = { next: ToolInfo[] };

const ToolPageContext = createContext<ToolPage>({ next: [] });

export function useToolPage() {
  return use(ToolPageContext);
}

function useToolAgent(id: ToolId, lang: Lang, messages: Messages) {
  useEffect(() => {
    const load = agents[`../tools/${id}/agent.ts`];
    if (!load || !agentReady()) return;
    const controller = new AbortController();
    load().then(
      (module) => registerAgentTools(module.agentTools(lang, messages), controller.signal),
      () => undefined,
    );
    return () => controller.abort();
  }, [id, lang, messages]);
}

export function ToolHost({ id, next }: { id: ToolId; next: ToolInfo[] }) {
  const lang = useLang();
  const messages = useMessages();
  const Ui = toolUi(id);
  const page = useMemo(() => ({ next }), [next]);
  useToolAgent(id, lang, messages);
  return (
    <ToolPageContext value={page}>
      <LoadFailure>
        <Suspense fallback={<div className="h-64 rounded-xl bg-muted/60" />}>
          <Ui lang={lang} />
        </Suspense>
      </LoadFailure>
    </ToolPageContext>
  );
}
