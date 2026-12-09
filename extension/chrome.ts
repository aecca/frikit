type Event<Listener> = {
  addListener(listener: Listener): void;
  removeListener(listener: Listener): void;
};

export type Tab = { id?: number; index: number; windowId: number };

export type MenuContext = "image" | "video" | "audio" | "link" | "selection" | "page";

export type MenuItem = {
  id: string;
  title?: string;
  type?: "normal" | "separator";
  contexts: MenuContext[];
  targetUrlPatterns?: string[];
  documentUrlPatterns?: string[];
};

export type MenuClick = {
  menuItemId: string | number;
  srcUrl?: string;
  linkUrl?: string;
  pageUrl?: string;
  selectionText?: string;
};

export type Port = {
  name: string;
  sender?: { tab?: Tab; origin?: string; frameId?: number };
  postMessage(message: unknown): void;
  disconnect(): void;
  onMessage: Event<(message: unknown) => void>;
  onDisconnect: Event<() => void>;
};

type Chrome = {
  runtime: {
    onInstalled: Event<() => void>;
    onConnect: Event<(port: Port) => void>;
    connect(info: { name: string }): Port;
    getManifest(): { homepage_url?: string };
    getPlatformInfo(): Promise<unknown>;
  };
  contextMenus: {
    create(item: MenuItem): void;
    removeAll(done: () => void): void;
    onClicked: Event<(click: MenuClick, tab?: Tab) => void>;
  };
  permissions: {
    request(permissions: { origins: string[] }): Promise<boolean>;
    contains(permissions: { origins: string[] }): Promise<boolean>;
  };
  tabs: {
    create(properties: { url: string; index?: number; openerTabId?: number; windowId?: number }): Promise<Tab>;
  };
  i18n: { getMessage(name: string): string };
};

export const chrome = (globalThis as unknown as { chrome: Chrome }).chrome;
