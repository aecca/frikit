import type { Lang } from "~/lib/paths";
import { en } from "./en.server";
import { es } from "./es.server";
import { pt } from "./pt.server";
import type { HubCopy } from "./types";

export const hubCopy: Record<Lang, HubCopy> = { es, pt, en };
