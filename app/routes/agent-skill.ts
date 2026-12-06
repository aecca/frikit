import { skill } from "~/lib/skill.server";

export function loader() {
  return new Response(skill.text, {
    headers: { "Content-Type": "text/markdown; charset=utf-8", "Access-Control-Allow-Origin": "*" },
  });
}
