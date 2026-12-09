import type { ToolInfo } from "~/lib/types";

export const tool = {
  id: "site-inspector",
  category: "dev",
  icon: "shield-check",
  slug: {
    es: "inspector-seo-dns",
    pt: "inspetor-seo-dns",
    en: "seo-dns-header-inspector",
  },
  internet: "always",
} satisfies ToolInfo;
