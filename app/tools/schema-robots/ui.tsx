import { useMemo, useState } from "react";
import { CodeView } from "~/components/code-view";
import { CopyButton } from "~/components/copy-button";
import { DownloadIcon, PlusIcon, Trash2Icon } from "~/components/icons";
import { MainButton } from "~/components/main-button";
import { Button } from "~/components/ui/button";
import { Checkbox } from "~/components/ui/checkbox";
import { Input } from "~/components/ui/input";
import { Label } from "~/components/ui/label";
import { SegmentedControl } from "~/components/ui/segmented-control";
import { Textarea } from "~/components/ui/textarea";
import { Canvas, Panel, PanelGroup, PanelResult, Workspace } from "~/components/workspace";
import { useMessages } from "~/i18n/context";
import { saveBlob } from "~/lib/download";
import type { Lang } from "~/lib/paths";
import { buildRobotsTxt, buildSchemaJson, buildSchemaScript, type SchemaInput, type SchemaKind } from "./logic";

const schemaKinds: SchemaKind[] = ["Article", "FAQPage", "Product", "LocalBusiness", "WebSite"];

export default function SchemaRobots({ lang: _lang }: { lang: Lang }) {
  const texts = useMessages().tools["schema-robots"];
  const t = texts.ui;
  const [tab, setTab] = useState<"schema" | "robots">("schema");

  const [schema, setSchema] = useState<SchemaInput>({
    kind: "FAQPage",
    name: t.sampleName,
    description: t.sampleDescription,
    url: "https://frikit.app",
    image: "https://frikit.app/og/es.png",
    author: "frikit",
    datePublished: "2026-06-01",
    price: "29.90",
    currency: "USD",
    phone: "+51 999 000 111",
    address: "Lima, Perú",
    faqs: [
      { question: t.sampleFaqQ, answer: t.sampleFaqA },
    ],
  });

  const [sitemapUrl, setSitemapUrl] = useState("https://frikit.app/sitemap.xml");
  const [disallowText, setDisallowText] = useState("/admin\n/privado");
  const [blockAi, setBlockAi] = useState(false);

  const schemaJson = useMemo(() => buildSchemaJson(schema), [schema]);
  const schemaScript = useMemo(() => buildSchemaScript(schema), [schema]);
  const robotsTxt = useMemo(
    () =>
      buildRobotsTxt({
        sitemapUrl,
        allowPaths: ["/"],
        disallowPaths: disallowText.split("\n"),
        blockAiCrawlers: blockAi,
      }),
    [sitemapUrl, disallowText, blockAi],
  );

  function updateFaq(index: number, patch: Partial<{ question: string; answer: string }>) {
    setSchema((prev) => ({
      ...prev,
      faqs: prev.faqs.map((item, i) => (i === index ? { ...item, ...patch } : item)),
    }));
  }

  return (
    <Workspace>
      <Canvas aria-label={texts.name} className="gap-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedControl
            aria-label={t.modeLabel}
            value={tab}
            onValueChange={setTab}
            options={[
              { value: "schema", label: "Schema JSON-LD" },
              { value: "robots", label: "robots.txt" },
            ]}
          />
          {tab === "schema" ? (
            <div className="flex gap-2">
              <CopyButton value={schemaScript} label={t.copyScript} size="sm" />
              <CopyButton value={schemaJson} label="JSON" size="sm" />
            </div>
          ) : (
            <div className="flex gap-2">
              <CopyButton value={robotsTxt} size="sm" />
              <Button
                variant="outline"
                size="sm"
                onClick={() => saveBlob(new Blob([robotsTxt], { type: "text/plain;charset=utf-8" }), "robots.txt")}
              >
                <DownloadIcon />
                robots.txt
              </Button>
            </div>
          )}
        </div>

        {tab === "schema" ? (
          <CodeView
            ariaLabel="Schema JSON-LD"
            code={schemaJson}
            language="json"
            lineNumbers
            className="min-h-[24rem] flex-1"
          />
        ) : (
          <CodeView
            ariaLabel="robots.txt"
            code={robotsTxt}
            language="yaml"
            lineNumbers
            className="min-h-[24rem] flex-1"
          />
        )}
      </Canvas>

      <Panel aria-label={texts.name}>
        {tab === "schema" ? (
          <>
            <PanelGroup label={t.schemaType}>
              <div className="flex flex-wrap gap-1.5">
                {schemaKinds.map((kind) => (
                  <Button
                    key={kind}
                    variant={schema.kind === kind ? "default" : "outline"}
                    size="sm"
                    onClick={() => setSchema((prev) => ({ ...prev, kind }))}
                  >
                    {kind}
                  </Button>
                ))}
              </div>
            </PanelGroup>

            {schema.kind === "FAQPage" ? (
              <PanelGroup label={t.faqHeading}>
                <div className="grid max-h-80 gap-3 overflow-y-auto pr-1">
                  {schema.faqs.map((faq, idx) => (
                    <div key={`faq-${idx}`} className="grid gap-1.5 rounded-lg border bg-background p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-medium text-muted-foreground">#{idx + 1}</span>
                        {schema.faqs.length > 1 && (
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            aria-label={t.removeFaq}
                            onClick={() => setSchema((prev) => ({ ...prev, faqs: prev.faqs.filter((_, i) => i !== idx) }))}
                          >
                            <Trash2Icon className="size-3.5" />
                          </Button>
                        )}
                      </div>
                      <Input
                        placeholder={t.questionPlaceholder}
                        value={faq.question}
                        onChange={(e) => updateFaq(idx, { question: e.target.value })}
                      />
                      <Textarea
                        rows={2}
                        placeholder={t.answerPlaceholder}
                        value={faq.answer}
                        onChange={(e) => updateFaq(idx, { answer: e.target.value })}
                        className="min-h-14 text-sm"
                      />
                    </div>
                  ))}
                </div>
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setSchema((prev) => ({ ...prev, faqs: [...prev.faqs, { question: "", answer: "" }] }))}
                >
                  <PlusIcon />
                  {t.addFaq}
                </Button>
              </PanelGroup>
            ) : (
              <PanelGroup label={t.fieldsHeading}>
                <div className="grid gap-2">
                  <Input placeholder={t.nameLabel} value={schema.name} onChange={(e) => setSchema((p) => ({ ...p, name: e.target.value }))} />
                  <Textarea
                    rows={2}
                    placeholder={t.descLabel}
                    value={schema.description}
                    onChange={(e) => setSchema((p) => ({ ...p, description: e.target.value }))}
                    className="min-h-16 text-sm"
                  />
                  <Input placeholder="URL (https://…)" value={schema.url} onChange={(e) => setSchema((p) => ({ ...p, url: e.target.value }))} />
                  <Input placeholder={t.imageLabel} value={schema.image} onChange={(e) => setSchema((p) => ({ ...p, image: e.target.value }))} />
                  {schema.kind === "Article" && (
                    <div className="grid grid-cols-2 gap-2">
                      <Input placeholder={t.authorLabel} value={schema.author} onChange={(e) => setSchema((p) => ({ ...p, author: e.target.value }))} />
                      <Input type="date" value={schema.datePublished} onChange={(e) => setSchema((p) => ({ ...p, datePublished: e.target.value }))} />
                    </div>
                  )}
                  {schema.kind === "Product" && (
                    <div className="grid grid-cols-2 gap-2">
                      <Input placeholder={t.priceLabel} value={schema.price} onChange={(e) => setSchema((p) => ({ ...p, price: e.target.value }))} />
                      <Input placeholder="USD / PEN / MXN" value={schema.currency} onChange={(e) => setSchema((p) => ({ ...p, currency: e.target.value }))} />
                    </div>
                  )}
                  {schema.kind === "LocalBusiness" && (
                    <div className="grid gap-2">
                      <Input placeholder={t.phoneLabel} value={schema.phone} onChange={(e) => setSchema((p) => ({ ...p, phone: e.target.value }))} />
                      <Input placeholder={t.addressLabel} value={schema.address} onChange={(e) => setSchema((p) => ({ ...p, address: e.target.value }))} />
                    </div>
                  )}
                </div>
              </PanelGroup>
            )}

            <PanelResult>
              <CopyButton value={schemaScript} label={t.copyScript} />
            </PanelResult>
          </>
        ) : (
          <>
            <PanelGroup label="Sitemap URL">
              <Input value={sitemapUrl} onChange={(e) => setSitemapUrl(e.target.value)} placeholder="https://tusitio.com/sitemap.xml" />
            </PanelGroup>
            <PanelGroup label={t.disallowLabel}>
              <Textarea
                rows={4}
                value={disallowText}
                onChange={(e) => setDisallowText(e.target.value)}
                placeholder="/admin&#10;/api"
                className="font-mono text-xs"
              />
            </PanelGroup>
            <Label className="flex w-fit items-center gap-2 text-sm font-normal">
              <Checkbox checked={blockAi} onCheckedChange={(next) => setBlockAi(next === true)} />
              {t.blockAiCrawlers}
            </Label>
            <PanelResult>
              <MainButton
                size="lg"
                className="w-full"
                onClick={() => saveBlob(new Blob([robotsTxt], { type: "text/plain;charset=utf-8" }), "robots.txt")}
              >
                <DownloadIcon />
                {t.downloadRobots}
              </MainButton>
            </PanelResult>
          </>
        )}
      </Panel>
    </Workspace>
  );
}
