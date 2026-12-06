import { siteUrl } from "~/lib/seo.server";
import { skill, skillDigest } from "~/lib/skill.server";

export async function loader() {
  return Response.json(
    {
      $schema: "https://schemas.agentskills.io/discovery/0.2.0/schema.json",
      skills: [
        {
          name: skill.name,
          type: "skill-md",
          description: skill.description,
          url: siteUrl + skill.path,
          digest: await skillDigest(),
        },
      ],
    },
    { headers: { "Access-Control-Allow-Origin": "*" } },
  );
}
