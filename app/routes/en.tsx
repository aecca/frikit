import { AppFrame } from "~/components/app-frame";
import { RouteError } from "~/components/route-error";
import messages from "~/i18n/en";
import type { Route } from "./+types/en";

export default function English() {
  return <AppFrame lang="en" messages={messages} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <AppFrame lang="en" messages={messages}>
      <RouteError error={error} />
    </AppFrame>
  );
}
