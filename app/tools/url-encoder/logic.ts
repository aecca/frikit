export type UrlParts = {
  scheme: string | null;
  authority: string | null;
  slashes: boolean;
  user: string | null;
  host: string | null;
  port: string | null;
  path: string;
  query: string | null;
  fragment: string | null;
  queryOnly: boolean;
};

export type Param = { name: string; value: string; raw?: string };

const escapeRun = /(?:%[0-9A-Fa-f]{2})+/g;
const escape = /%[0-9A-Fa-f]{2}/;
const shape = /^(?:([A-Za-z][A-Za-z0-9+.-]*):)?(?:\/\/([^/?#]*))?([^?#]*)(?:\?([^#]*))?(?:#([\s\S]*))?$/;
const bareHost = /^(?:localhost|[\w-]+(?:\.[\w-]+)+)(?::\d+)?(?:[/?#]|$)/;
const authorityShape = /^(?:([^@]*)@)?(\[[^\]]*\]|[^:]*)(?::(\d*))?$/;

function decodeRun(run: string) {
  const bytes = new Uint8Array(run.length / 3);
  for (let index = 0; index < bytes.length; index++) bytes[index] = parseInt(run.slice(index * 3 + 1, index * 3 + 3), 16);
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1252").decode(bytes);
  }
}

export function encodeUrl(text: string, full: boolean) {
  const safe = text.toWellFormed();
  if (!full) return encodeURIComponent(safe);
  return safe
    .split(/(%[0-9A-Fa-f]{2})/)
    .map((piece) => (escape.test(piece) && piece.length === 3 ? piece : encodeURI(piece)))
    .join("");
}

export function decodeUrl(text: string, plusAsSpace: boolean) {
  return (plusAsSpace ? text.replace(/\+/g, " ") : text).replace(escapeRun, decodeRun);
}

export function splitUrl(text: string): UrlParts {
  const trimmed = text.trim();
  const queryOnly = trimmed.startsWith("?") || /^[^/:#?=]+=/.test(trimmed);
  if (queryOnly) {
    const [query, fragment] = trimmed.replace(/^\?/, "").split(/#([\s\S]*)/);
    return {
      scheme: null,
      authority: null,
      slashes: false,
      user: null,
      host: null,
      port: null,
      path: "",
      query,
      fragment: fragment ?? null,
      queryOnly: true,
    };
  }
  const prefixed = !trimmed.includes("://") && bareHost.test(trimmed);
  const [, scheme, authority, path, query, fragment] = shape.exec(prefixed ? `//${trimmed}` : trimmed) ?? [];
  const [, user, host, port] = authority === undefined ? [] : (authorityShape.exec(authority) ?? []);
  return {
    scheme: scheme ?? null,
    authority: authority ?? null,
    slashes: authority !== undefined && !prefixed,
    user: user ?? null,
    host: host ?? (authority === undefined ? null : authority),
    port: port || null,
    path: path ?? "",
    query: query ?? null,
    fragment: fragment ?? null,
    queryOnly: false,
  };
}

export function readQuery(query: string): Param[] {
  return query
    .split("&")
    .filter((raw) => raw !== "")
    .map((raw) => {
      const equals = raw.indexOf("=");
      const name = equals === -1 ? raw : raw.slice(0, equals);
      const value = equals === -1 ? "" : raw.slice(equals + 1);
      return { name: decodeUrl(name, true), value: decodeUrl(value, true), raw };
    });
}

export function writeQuery(params: Param[]) {
  return params
    .filter((param) => param.raw !== undefined || param.name !== "" || param.value !== "")
    .map((param) => param.raw ?? `${encodeURIComponent(param.name.toWellFormed())}=${encodeURIComponent(param.value.toWellFormed())}`)
    .join("&");
}

export function joinUrl(parts: UrlParts, query: string) {
  const fragment = parts.fragment === null ? "" : `#${parts.fragment}`;
  if (parts.queryOnly) return query + fragment;
  return (
    (parts.scheme === null ? "" : `${parts.scheme}:`) +
    (parts.authority === null ? "" : (parts.slashes ? "//" : "") + parts.authority) +
    parts.path +
    (query ? `?${query}` : "") +
    fragment
  );
}
