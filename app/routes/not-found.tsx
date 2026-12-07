import { RouteError } from "~/components/route-error";

export function meta() {
  return [
    { title: "404 · frikit" },
    { name: "robots", content: "noindex, follow" },
  ];
}

export default function NotFound() {
  return <RouteError />;
}
