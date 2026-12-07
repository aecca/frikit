export type PageElement = { tagName: string; textContent: string | null; getAttribute: (name: string) => string | null };

export type PageDocument = { documentElement: PageElement | null; getElementsByTagName: (name: string) => ArrayLike<PageElement> };

export type Meta = { name: string; property: string; content: string };

export type Link = { rel: string[]; href: string; hreflang: string };

export type Heading = { level: number; text: string };

export type Image = { src: string; alt: string | null };

export type Anchor = { href: string; rel: string[] };

export type RawPage = {
  lang: string | null;
  titles: string[];
  metas: Meta[];
  links: Link[];
  headings: Heading[];
  images: Image[];
  anchors: Anchor[];
  jsonLd: string[];
};

function all(doc: PageDocument, name: string) {
  return Array.from(doc.getElementsByTagName(name));
}

function clean(text: string | null) {
  return (text ?? "").replace(/\s+/g, " ").trim();
}

function attribute(element: PageElement, name: string) {
  return (element.getAttribute(name) ?? "").trim();
}

function words(text: string) {
  return text.toLowerCase().split(/\s+/).filter(Boolean);
}

export function readPage(doc: PageDocument): RawPage {
  const lang = doc.documentElement?.getAttribute("lang") ?? null;
  return {
    lang: lang === null ? null : lang.trim(),
    titles: all(doc, "title")
      .filter((element) => element.tagName === "TITLE")
      .map((element) => clean(element.textContent)),
    metas: all(doc, "meta").map((element) => ({
      name: attribute(element, "name").toLowerCase(),
      property: attribute(element, "property").toLowerCase(),
      content: clean(element.getAttribute("content")),
    })),
    links: all(doc, "link").map((element) => ({
      rel: words(attribute(element, "rel")),
      href: attribute(element, "href"),
      hreflang: attribute(element, "hreflang"),
    })),
    headings: all(doc, "*")
      .filter((element) => /^h[1-6]$/i.test(element.tagName))
      .map((element) => ({ level: Number(element.tagName[1]), text: clean(element.textContent) })),
    images: all(doc, "img").map((element) => ({ src: attribute(element, "src"), alt: element.getAttribute("alt") })),
    anchors: all(doc, "a").map((element) => ({ href: attribute(element, "href"), rel: words(attribute(element, "rel")) })),
    jsonLd: all(doc, "script")
      .filter((element) => attribute(element, "type").toLowerCase() === "application/ld+json")
      .map((element) => element.textContent ?? ""),
  };
}

export function parsePage(html: string) {
  return readPage(new DOMParser().parseFromString(html, "text/html"));
}
