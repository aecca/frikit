import { AppFrame } from "~/components/app-frame";
import { RouteError } from "~/components/route-error";
import messages from "~/i18n/pt";
import type { Route } from "./+types/pt";

export default function Portuguese() {
  return <AppFrame lang="pt" messages={messages} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <AppFrame lang="pt" messages={messages}>
      <RouteError error={error} />
    </AppFrame>
  );
}
