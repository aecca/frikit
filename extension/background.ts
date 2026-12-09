import { encodeBytes } from "../app/lib/base64";
import { deliveryLimit, extensionParam, type Target } from "../app/lib/extension-channel";
import { homePath, langs } from "../app/lib/paths";
import { chrome, type MenuClick, type Port, type Tab } from "./chrome";
import { download } from "./download";
import { actionFor, menuItems } from "./menus";
import { chunkSize, type FromScript, type FromWorker, portName } from "./port";

type Ready = Exclude<FromWorker, { type: "file" | "chunk" }> | { type: "file"; tool: Target; file: File };

type Pending = { tab: Promise<number | undefined>; ready: Promise<Ready>; stop: () => void };

const frikit = new URL(chrome.runtime.getManifest().homepage_url ?? "https://frikit.app");
const lang = langs.find((each) => each === chrome.i18n.getMessage("lang")) ?? "en";
const unclaimed = new Map<string, Pending>();
const forgetAfter = 5 * 60 * 1000;
let working = 0;
let beat: ReturnType<typeof setInterval> | undefined;

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    for (const item of menuItems((name) => chrome.i18n.getMessage(name))) chrome.contextMenus.create(item);
  });
});

chrome.contextMenus.onClicked.addListener(onClicked);
chrome.runtime.onConnect.addListener(onConnect);

function onClicked(click: MenuClick, tab?: Tab) {
  const action = actionFor(click.menuItemId);
  if (!action) return;
  if (action.source === "text") {
    const text = click.selectionText ?? "";
    if (text.trim()) open(tab, async () => ({ type: "text", tool: action.tool, text }));
    return;
  }
  if (action.source === "page") {
    const page = parsed(click.pageUrl);
    if (page && isWeb(page)) open(tab, async () => ({ type: "text", tool: action.tool, text: withoutHash(page) }));
    return;
  }
  const source = parsed(action.source === "pdf" || action.source === "file" ? click.linkUrl : click.srcUrl);
  void allowed(source).then((granted) => {
    if (granted) open(tab, (signal) => fetched(source, action.tool, signal));
  });
}

function parsed(address: string | undefined) {
  try {
    return address ? new URL(address) : undefined;
  } catch {
    return undefined;
  }
}

function isWeb(url: URL) {
  return url.protocol === "https:" || url.protocol === "http:";
}

function withoutHash(url: URL) {
  url.hash = "";
  return url.href;
}

function allowed(source: URL | undefined) {
  if (!source || !isWeb(source)) return Promise.resolve(true);
  const origins = [`${source.protocol}//${source.hostname}/*`];
  return chrome.permissions.request({ origins }).catch(() => chrome.permissions.contains({ origins }));
}

async function fetched(source: URL | undefined, tool: Target, signal: AbortSignal): Promise<Ready> {
  if (!source || !(isWeb(source) || source.protocol === "data:")) return { type: "problem", problem: "download" };
  const result = await download(source, { limit: deliveryLimit, fallback: chrome.i18n.getMessage("file"), signal });
  return "file" in result ? { type: "file", tool, file: result.file } : { type: "problem", problem: result.problem };
}

function keepAwake<Value>(work: Promise<Value>) {
  working += 1;
  beat ??= setInterval(() => void chrome.runtime.getPlatformInfo(), 20_000);
  return work.finally(() => {
    working -= 1;
    if (working > 0) return;
    clearInterval(beat);
    beat = undefined;
  });
}

function open(tab: Tab | undefined, make: (signal: AbortSignal) => Promise<Ready>) {
  const token = crypto.randomUUID();
  const control = new AbortController();
  const url = new URL(homePath(lang), frikit);
  url.searchParams.set(extensionParam, token);
  const beside = tab ? { index: tab.index + 1, windowId: tab.windowId, ...(tab.id !== undefined && { openerTabId: tab.id }) } : {};
  unclaimed.set(token, {
    tab: chrome.tabs.create({ url: url.href, ...beside }).then(
      (created) => created.id,
      () => undefined,
    ),
    ready: keepAwake(make(control.signal)),
    stop: () => control.abort(),
  });
  setTimeout(() => {
    unclaimed.get(token)?.stop();
    unclaimed.delete(token);
  }, forgetAfter);
}

function onConnect(port: Port) {
  if (port.name !== portName || port.sender?.origin !== frikit.origin || port.sender.frameId !== 0) {
    port.disconnect();
    return;
  }
  let claimed: Pending | undefined;
  let file: File | undefined;
  let sent = 0;

  function send(message: FromWorker) {
    port.postMessage(message);
  }

  async function start(token: string) {
    claimed = unclaimed.get(token);
    unclaimed.delete(token);
    if (!claimed || (await claimed.tab) !== port.sender?.tab?.id) {
      send({ type: "problem", problem: "download" });
      return;
    }
    const ready = await claimed.ready;
    if (ready.type !== "file") {
      send(ready);
      return;
    }
    file = ready.file;
    send({ type: "file", tool: ready.tool, name: file.name, mime: file.type, size: file.size });
  }

  async function next() {
    if (!file || sent >= file.size) return;
    const from = sent;
    sent = Math.min(file.size, sent + chunkSize);
    send({ type: "chunk", data: encodeBytes(new Uint8Array(await file.slice(from, sent).arrayBuffer()), "standard") });
  }

  port.onMessage.addListener((message) => {
    const asked = message as FromScript;
    if (asked.type === "start" && typeof asked.token === "string" && !claimed) void start(asked.token);
    if (asked.type === "next") void next();
  });
  port.onDisconnect.addListener(() => claimed?.stop());
}
