import { ShieldCheck } from "lucide";
import type { ToolInfo } from "~/lib/types";

export const tool: ToolInfo = {
  id: "site-inspector",
  category: "dev",
  icon: ShieldCheck,
  layout: "workspace",
  slug: {
    es: "inspector-seo-dns",
    pt: "inspetor-seo-dns",
    en: "seo-dns-header-inspector",
  },
};
