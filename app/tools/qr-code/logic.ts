import QRCode from "qrcode";

export type WifiSecurity = "WPA" | "WEP" | "nopass";

export type Wifi = { ssid: string; password: string; security: WifiSecurity; hidden: boolean };

export function qrSvg(text: string, { margin = 4, color = "#000000", background = "#ffffff" } = {}) {
  const { modules } = QRCode.create(text, { errorCorrectionLevel: "M" });
  const size = modules.size + margin * 2;
  let path = "";
  for (let y = 0; y < modules.size; y++) {
    let x = 0;
    while (x < modules.size) {
      if (!modules.get(y, x)) {
        x++;
        continue;
      }
      let run = 1;
      while (x + run < modules.size && modules.get(y, x + run)) run++;
      path += `M${x + margin} ${y + margin}h${run}v1h-${run}z`;
      x += run;
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}" shape-rendering="crispEdges"><rect width="${size}" height="${size}" fill="${background}"/><path d="${path}" fill="${color}"/></svg>`;
  return { svg, size };
}

export function pixelSize(modules: number, target = 1024) {
  return Math.ceil(target / modules) * modules;
}

function escapeWifi(value: string) {
  return value.replace(/([\\;,:"])/g, "\\$1");
}

export function wifiText({ ssid, password, security, hidden }: Wifi) {
  const secret = security === "nopass" ? "" : `P:${escapeWifi(password)};`;
  return `WIFI:T:${security};S:${escapeWifi(ssid)};${secret}${hidden ? "H:true;" : ""};`;
}

export function whatsappLink(phone: string, message: string) {
  const number = phone.replace(/\D/g, "");
  return `https://wa.me/${number}${message.trim() ? `?text=${encodeURIComponent(message.trim())}` : ""}`;
}
