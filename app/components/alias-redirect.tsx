import { Navigate, useLocation } from "react-router";
import { ErrorPage } from "~/components/error-page";
import { aliasTarget } from "~/lib/redirects";

export default function AliasRedirect() {
  const { pathname, search, hash } = useLocation();
  const target = aliasTarget(pathname);
  if (!target) return <ErrorPage />;
  return <Navigate replace to={`${target}${search}${hash}`} />;
}
