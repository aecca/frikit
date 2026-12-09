import { decodeBase64 } from "../app/lib/base64";
import { type Delivery, extensionParam, fromExtension, isPageReady } from "../app/lib/extension-channel";
import { chrome } from "./chrome";
import { type FromScript, type FromWorker, gather, portName } from "./port";

const token = new URLSearchParams(window.location.search).get(extensionParam);

if (token) receive(token);

function receive(token: string) {
  const port = chrome.runtime.connect({ name: portName });
  const bytes = gather();
  let result: Delivery | undefined;
  let ready = false;
  let header: Extract<FromWorker, { type: "file" }> | undefined;
  const beat = setInterval(() => {
    if (ready && !result) tell({ type: "waiting" });
  }, 5000);

  function tell(delivery: Delivery) {
    window.postMessage(fromExtension(delivery), window.location.origin);
  }

  function ask(message: FromScript) {
    port.postMessage(message);
  }

  function finish(delivery: Delivery) {
    if (result) return;
    result = delivery;
    clearInterval(beat);
    port.disconnect();
    if (ready) tell(delivery);
  }

  function take(data: string) {
    const decoded = decodeBase64(data);
    if (!header || !decoded.ok) {
      finish({ type: "problem", problem: "download" });
      return;
    }
    bytes.add(decoded.bytes);
    if (bytes.size() < header.size) {
      ask({ type: "next" });
      return;
    }
    const file = bytes.file(header.name, header.mime);
    finish(file.size === header.size ? { type: "open", tool: header.tool, files: [file] } : { type: "problem", problem: "download" });
  }

  window.addEventListener("message", (event) => {
    if (event.source !== window || event.origin !== window.location.origin || !isPageReady(event.data)) return;
    ready = true;
    tell(result ?? { type: "waiting" });
  });

  port.onMessage.addListener((message) => {
    const data = message as FromWorker;
    if (data.type === "file") {
      header = data;
      ask({ type: "next" });
    } else if (data.type === "chunk") take(data.data);
    else if (data.type === "text") finish(data);
    else if (data.type === "problem") finish(data);
  });

  port.onDisconnect.addListener(() => finish({ type: "problem", problem: "download" }));
  ask({ type: "start", token });
}
