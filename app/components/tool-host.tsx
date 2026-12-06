import {
  Component,
  createContext,
  lazy,
  Suspense,
  use,
  useEffect,
  type ComponentType,
  type LazyExoticComponent,
  type ReactNode,
} from "react";
import { Button } from "~/components/ui/button";
import { type AgentTool, agentReady, registerAgentTools } from "~/lib/agent";
import { ui } from "~/lib/i18n";
import type { Lang } from "~/lib/paths";
import type { ToolCard } from "~/lib/types";

type ToolUi = ComponentType<{ lang: Lang }>;

const loaders = import.meta.glob<{ default: ToolUi }>("../tools/*/ui.tsx");
const loaded = new Map<string, LazyExoticComponent<ToolUi>>();
const agents = import.meta.glob<{ agentTools: (lang: Lang) => AgentTool[] }>("../tools/*/agent.ts");

function toolUi(id: string) {
  const cached = loaded.get(id);
  if (cached) return cached;
  const load = loaders[`../tools/${id}/ui.tsx`];
  if (!load) throw new Error(`Missing UI for tool ${id}`);
  const component = lazy(load);
  loaded.set(id, component);
  return component;
}

class LoadFailure extends Component<{ lang: Lang; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const t = ui[this.props.lang];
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
}

type ToolPage = { lang: Lang; next: ToolCard[] };

const ToolPageContext = createContext<ToolPage>({ lang: "es", next: [] });

export function useToolPage() {
  return use(ToolPageContext);
}

function useToolAgent(id: string, lang: Lang) {
  useEffect(() => {
    const load = agents[`../tools/${id}/agent.ts`];
    if (!load || !agentReady()) return;
    const controller = new AbortController();
    load().then(
      (module) => registerAgentTools(module.agentTools(lang), controller.signal),
      () => undefined,
    );
    return () => controller.abort();
  }, [id, lang]);
}

export function ToolHost({ id, lang, next }: { id: string; lang: Lang; next: ToolCard[] }) {
  const Ui = toolUi(id);
  useToolAgent(id, lang);
  return (
    <ToolPageContext value={{ lang, next }}>
      <LoadFailure lang={lang}>
        <Suspense fallback={<div className="h-64 rounded-xl bg-muted/60" />}>
          <Ui lang={lang} />
        </Suspense>
      </LoadFailure>
    </ToolPageContext>
  );
}
