import { describe, expect, it } from "vitest";
import { buildSeoHeadHtml, descriptionStatus, parseBreadcrumb, titleStatus } from "./logic";

describe("seo-preview logic", () => {
  it("evaluates title and description pixel budgets and statuses", () => {
    expect(titleStatus("").status).toBe("empty");
    expect(titleStatus("Hola").status).toBe("short");
    expect(titleStatus("Herramientas gratis de PDF e imágenes · frikit").status).toBe("good");
    expect(titleStatus("A".repeat(75)).status).toBe("long");

    expect(descriptionStatus("Convierte, comprime y edita PDFs, imágenes, audio y video directamente en tu navegador sin subir tus archivos ni crear cuenta.").status).toBe("good");
    expect(descriptionStatus("Texto ".repeat(40)).status).toBe("long");
  });

  it("parses breadcrumb trails and generates escaped HTML meta tags", () => {
    expect(parseBreadcrumb("https://frikit.app/pdf-a-word")).toEqual({
      host: "frikit.app",
      trail: "https://frikit.app › pdf-a-word",
    });

    const html = buildSeoHeadHtml({
      title: 'PDF a Word "Gratis" & Local',
      description: "Convierte PDF a Word editable en tu navegador.",
      url: "https://frikit.app/pdf-a-word",
      siteName: "frikit",
      imageUrl: "https://frikit.app/og/es-pdf.png",
      twitterCard: "summary_large_image",
      robots: "index, follow",
    });
    expect(html).toContain("<title>PDF a Word &quot;Gratis&quot; &amp; Local</title>".replace("&quot;", '"').replace("&quot;", '"'));
    expect(html).toContain('property="og:title" content="PDF a Word &quot;Gratis&quot; &amp; Local"');
    expect(html).toContain('name="twitter:card" content="summary_large_image"');
  });
});
