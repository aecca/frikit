import { useSyncExternalStore } from "react";
import { kept, keptScript } from "./place";
import type { ToolInfo } from "./types";

export const countries = ["PE", "MX", "CO", "AR", "CL", "EC", "BR", "UY"] as const;

export type Country = (typeof countries)[number];

export type View = Country | "other" | "any";

export const views: readonly View[] = ["any", ...countries, "other"];

export const countryZones: Record<Country, readonly string[]> = {
  PE: ["America/Lima"],
  MX: [
    "America/Mexico_City",
    "America/Cancun",
    "America/Merida",
    "America/Monterrey",
    "America/Matamoros",
    "America/Chihuahua",
    "America/Ciudad_Juarez",
    "America/Ojinaga",
    "America/Mazatlan",
    "America/Bahia_Banderas",
    "America/Hermosillo",
    "America/Tijuana",
  ],
  CO: ["America/Bogota"],
  AR: [
    "America/Argentina/Buenos_Aires",
    "America/Argentina/Cordoba",
    "America/Argentina/Salta",
    "America/Argentina/Jujuy",
    "America/Argentina/Tucuman",
    "America/Argentina/Catamarca",
    "America/Argentina/La_Rioja",
    "America/Argentina/San_Juan",
    "America/Argentina/Mendoza",
    "America/Argentina/San_Luis",
    "America/Argentina/Rio_Gallegos",
    "America/Argentina/Ushuaia",
    "America/Buenos_Aires",
    "America/Cordoba",
    "America/Jujuy",
    "America/Catamarca",
    "America/Mendoza",
  ],
  CL: ["America/Santiago", "America/Coyhaique", "America/Punta_Arenas", "Pacific/Easter"],
  EC: ["America/Guayaquil", "Pacific/Galapagos"],
  BR: [
    "America/Sao_Paulo",
    "America/Noronha",
    "America/Belem",
    "America/Fortaleza",
    "America/Recife",
    "America/Araguaina",
    "America/Maceio",
    "America/Bahia",
    "America/Campo_Grande",
    "America/Cuiaba",
    "America/Santarem",
    "America/Porto_Velho",
    "America/Boa_Vista",
    "America/Manaus",
    "America/Eirunepe",
    "America/Rio_Branco",
  ],
  UY: ["America/Montevideo"],
};

const zoneCountry = Object.fromEntries(
  Object.entries(countryZones).flatMap(([country, zones]) => zones.map((zone) => [zone, country])),
);

export const chosenKey = "frikit:country";

export const countryScript = `(function(){var s=null,c="";try{s=${keptScript}.getItem(${JSON.stringify(chosenKey)})}catch(e){}try{var z=Intl.DateTimeFormat().resolvedOptions().timeZone;c=${JSON.stringify(zoneCountry)}[z]||(/^(Africa|America|Antarctica|Asia|Atlantic|Australia|Europe|Indian|Pacific)\\//.test(z)?"other":"")}catch(e){}if(${JSON.stringify(views)}.indexOf(s)>-1)c=s==="any"?"":s;if(c)document.documentElement.dataset.country=c})()`;

export function shownIn(tool: Pick<ToolInfo, "countries">, view: View) {
  if (!tool.countries || view === "any") return true;
  return view !== "other" && tool.countries.includes(view);
}

function isView(value: string | undefined): value is View {
  return views.some((view) => view === value);
}

export function visitorView(): View {
  if (typeof document === "undefined") return "any";
  const value = document.documentElement.dataset.country;
  return isView(value) ? value : "any";
}

const viewListeners = new Set<() => void>();

function showView(view: View) {
  if (view === "any") delete document.documentElement.dataset.country;
  else document.documentElement.dataset.country = view;
  for (const listener of viewListeners) listener();
}

export function chooseView(view: View) {
  try {
    kept().setItem(chosenKey, view);
  } catch {}
  showView(view);
}

function subscribeView(listener: () => void) {
  const sync = (event: StorageEvent) => {
    if (event.key === chosenKey && isView(event.newValue ?? undefined)) showView(event.newValue as View);
  };
  viewListeners.add(listener);
  window.addEventListener("storage", sync);
  return () => {
    viewListeners.delete(listener);
    window.removeEventListener("storage", sync);
  };
}

export function useVisitorView() {
  return useSyncExternalStore(subscribeView, visitorView, (): View => "any");
}

export function visitorCountry(): Country | null {
  const view = visitorView();
  return view === "any" || view === "other" ? null : view;
}

export function withVisitorRegion(languages: readonly string[]): readonly string[] {
  const country = visitorCountry();
  return country ? [`und-${country}`, ...languages] : languages;
}

function inViews(where: readonly View[]) {
  return where.length === views.length ? undefined : where.join(" ");
}

export function placeTools(list: readonly ToolInfo[], limit = Infinity) {
  const used = new Map<View, number>();
  return list.flatMap((tool) => {
    const where = views.filter((view) => shownIn(tool, view) && (used.get(view) ?? 0) < limit);
    for (const view of where) used.set(view, (used.get(view) ?? 0) + 1);
    return where.length > 0 ? [{ tool, in: inViews(where) }] : [];
  });
}

export function countIn(list: readonly ToolInfo[], view: View) {
  return list.filter((tool) => shownIn(tool, view)).length;
}

export function byView<Value>(read: (view: View) => Value) {
  const grouped = new Map<Value, View[]>();
  for (const view of views) {
    const value = read(view);
    grouped.set(value, [...(grouped.get(value) ?? []), view]);
  }
  return [...grouped].map(([value, where]) => ({ value, in: inViews(where) }));
}
