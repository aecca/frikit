import { AppFrame } from "~/components/app-frame";
import { ErrorPage } from "~/components/error-page";
import messages from "~/i18n/es";
import type { Route } from "./+types/es";

export default function Spanish() {
  return <AppFrame lang="es" messages={messages} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <AppFrame lang="es" messages={messages}>
      <ErrorPage error={error} />
    </AppFrame>
  );
}
