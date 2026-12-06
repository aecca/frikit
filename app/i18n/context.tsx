import { createContext, use, useMemo, type ReactNode } from "react";
import type { Lang } from "~/lib/paths";
import type { Messages } from "./es";

type Locale = { lang: Lang; messages: Messages };

const LocaleContext = createContext<Locale | null>(null);

export function MessagesProvider({ lang, messages, children }: Locale & { children: ReactNode }) {
  const value = useMemo(() => ({ lang, messages }), [lang, messages]);
  return <LocaleContext value={value}>{children}</LocaleContext>;
}

function useLocale() {
  const locale = use(LocaleContext);
  if (!locale) throw new Error("useMessages needs a MessagesProvider above it");
  return locale;
}

export function useMessages() {
  return useLocale().messages;
}

export function useLang() {
  return useLocale().lang;
}
