import { AppFrame } from "~/components/app-frame";
import { ErrorPage } from "~/components/error-page";
import messages from "~/i18n/en";
import type { Route } from "./+types/en";

export default function English() {
  return <AppFrame lang="en" messages={messages} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <AppFrame lang="en" messages={messages}>
      <ErrorPage error={error} />
    </AppFrame>
  );
}
