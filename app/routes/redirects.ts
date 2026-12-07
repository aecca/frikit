import { redirectsFile } from "~/lib/redirects";

export function loader() {
  return new Response(redirectsFile(), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
}
