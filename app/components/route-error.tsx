import { lazy, Suspense } from "react";
import { isRouteErrorResponse } from "react-router";
import { ErrorPage } from "~/components/error-page";

const AliasRedirect = lazy(() => import("~/components/alias-redirect"));

export function RouteError({ error }: { error?: unknown }) {
  const missing = error === undefined || (isRouteErrorResponse(error) && error.status === 404);
  if (!missing) return <ErrorPage error={error} />;
  return (
    <Suspense fallback={null}>
      <AliasRedirect />
    </Suspense>
  );
}
