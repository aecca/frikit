import { CopyButton } from "~/components/copy-button";
import { useMessages } from "~/i18n/context";

export function LinkButton({ link, size }: { link: string; size?: "default" | "sm" }) {
  return <CopyButton value={link} label={useMessages().app.copyLink} size={size} />;
}
