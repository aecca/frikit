import { ErrorPage } from "~/components/error-page";

export function meta() {
  return [
    { title: "404 · frikit" },
    { name: "robots", content: "noindex, follow" },
  ];
}

export default function NotFound() {
  return <ErrorPage />;
}
