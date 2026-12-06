import { Link } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "url-encoder",
  category: "dev",
  icon: Link,
  slug: { es: "codificar-url", pt: "codificar-url", en: "url-encode-decode" },
  name: { es: "Codificar y decodificar URL", pt: "Codificar e decodificar URL", en: "URL encoder and decoder" },
  description: {
    es: "Codifica y decodifica URL, y edita sus parámetros uno a uno.",
    pt: "Codifique e decodifique URL, e edite os parâmetros um a um.",
    en: "Encode and decode URLs, and edit their parameters one by one.",
  },
  keywords: {
    es: ["urlencode", "urldecode", "decodificar url", "parametros url", "caracteres especiales url", "query string"],
    pt: ["urlencode", "urldecode", "decodificar url", "parametros url", "caracteres especiais url", "query string"],
    en: ["urlencode", "urldecode", "percent encoding", "url parameters", "query string parser", "url parser"],
  },
} satisfies ToolInfo;
