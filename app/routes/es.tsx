import { AppFrame } from "~/components/app-frame";
import { RouteError } from "~/components/route-error";
import messages from "~/i18n/es";
import type { Route } from "./+types/es";

export default function Spanish() {
  return <AppFrame lang="es" messages={messages} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <AppFrame lang="es" messages={messages}>
      <RouteError error={error} />
    </AppFrame>
  );
}
