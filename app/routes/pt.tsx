import { AppFrame } from "~/components/app-frame";
import { ErrorPage } from "~/components/error-page";
import messages from "~/i18n/pt";
import type { Route } from "./+types/pt";

export default function Portuguese() {
  return <AppFrame lang="pt" messages={messages} />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <AppFrame lang="pt" messages={messages}>
      <ErrorPage error={error} />
    </AppFrame>
  );
}
