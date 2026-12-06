import type { Lang } from "~/lib/paths";
import en from "./en";
import es, { type Messages } from "./es";
import pt from "./pt";

export const allMessages: Record<Lang, Messages> = { es, pt, en };
