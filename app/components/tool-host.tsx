import { useShortcut } from "@ui-sdk/react/shortcuts";
import { Component, createContext, lazy, memo, Suspense, use, useEffect, useMemo, type LazyExoticComponent, type ReactNode } from "react";
import { PetMark } from "~/components/logo";
import { Button } from "~/components/ui/button";
import { useLang, useMessages } from "~/i18n/context";
import type { Messages } from "~/i18n/es";
import { type AgentTool, agentReady, registerAgentTools } from "~/lib/agent";
import { mainAction, pressMainAction } from "~/lib/keyboard";
import type { Lang } from "~/lib/paths";
import { toolById } from "~/lib/registry";
import { loadToolUi, readyToolUi, type ToolUi } from "~/lib/tool-ui";
import type { ToolId, ToolInfo } from "~/lib/types";

const lazyUis = new Map<ToolId, LazyExoticComponent<ToolUi>>();
const agents = import.meta.glob<{ agentTools: (lang: Lang, messages: Messages) => AgentTool[] }>("../tools/*/agent.ts");

function Fill({ children }: { children: ReactNode }) {
  return <div className="flex flex-1 flex-col">{children}</div>;
}

function Column({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col px-(--gutter) pt-6 pb-16 sm:pt-8">
      <div className="flex w-full max-w-5xl flex-1 flex-col">{children}</div>
    </div>
  );
}

export function Opening() {
  const t = useMessages().app;
  return (
    <div role="status" className="grid flex-1 place-items-center py-24">
      <div className="grid animate-in justify-items-center gap-3.5 fade-in-0 fill-mode-both delay-300 duration-300 motion-reduce:animate-none">
        <PetMark className="pet-scan size-11" />
        <p className="text-[13.5px] text-muted-foreground">{t.opening}</p>
      </div>
    </div>
  );
}

function toolUi(id: ToolId): ToolUi {
  const waiting = lazyUis.get(id);
  if (waiting) return waiting;
  const ready = readyToolUi(id);
  if (ready) return ready;
  const component = lazy(() => loadToolUi(id));
  lazyUis.set(id, component);
  return component;
}

function Failure() {
  const t = useMessages().app;
  const offline = typeof navigator !== "undefined" && !navigator.onLine;
  return (
    <div role="alert" className="grid justify-items-start gap-4 px-(--gutter) py-8">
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

type ToolPage = { id?: ToolId; next: ToolInfo[] };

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

export const ToolHost = memo(function ToolHost({ id, next }: { id: ToolId; next: ToolInfo[] }) {
  const lang = useLang();
  const messages = useMessages();
  const Ui = toolUi(id);
  const page = useMemo(() => ({ id, next }), [id, next]);
  const Body = toolById(id).layout === "workspace" ? Fill : Column;
  useToolAgent(id, lang, messages);
  useShortcut("mod+enter", pressMainAction, { allowInInput: true, when: () => mainAction() !== null });
  return (
    <ToolPageContext value={page}>
      <Body>
        <LoadFailure>
          <Suspense fallback={<Opening />}>
            <Ui lang={lang} />
          </Suspense>
        </LoadFailure>
      </Body>
    </ToolPageContext>
  );
});
