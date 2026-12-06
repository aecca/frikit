import { describe, expect, it } from "vitest";
import { attributeOf, child, childrenOf, descendant, elementsOf, parseXml, textOf, XmlError } from "./xml";

const invoiceNs = "urn:oasis:names:specification:ubl:schema:xsd:Invoice-2";
const cbc = "urn:oasis:names:specification:ubl:schema:xsd:CommonBasicComponents-2";
const cac = "urn:oasis:names:specification:ubl:schema:xsd:CommonAggregateComponents-2";

function failure(xml: string) {
  try {
    parseXml(xml);
  } catch (error) {
    return error;
  }
  return undefined;
}

describe("parseXml", () => {
  it("reads elements, attributes and namespaces", () => {
    const root = parseXml(`<?xml version="1.0" encoding="UTF-8" standalone="no"?>
<Invoice xmlns="${invoiceNs}" xmlns:cbc="${cbc}" xmlns:cac="${cac}">
  <cbc:ID schemeID="6" schemeAgencyName='PE:SUNAT'>F001-00000482</cbc:ID>
  <cac:AccountingSupplierParty>
    <cac:Party><cac:PartyName><cbc:Name>ANDINA DEL SUR</cbc:Name></cac:PartyName></cac:Party>
  </cac:AccountingSupplierParty>
  <cbc:Note languageLocaleID="1000"/>
</Invoice>`);
    expect(root).toMatchObject({ name: "Invoice", prefix: "", local: "Invoice", ns: invoiceNs });
    const id = child(root, cbc, "ID");
    expect(textOf(id)).toBe("F001-00000482");
    expect(attributeOf(id, "schemeID")).toBe("6");
    expect(attributeOf(id, "schemeAgencyName")).toBe("PE:SUNAT");
    expect(attributeOf(id, "missing")).toBeUndefined();
    expect(textOf(descendant(root, cbc, "Name"))).toBe("ANDINA DEL SUR");
    expect(elementsOf(root).map((element) => element.name)).toEqual(["cbc:ID", "cac:AccountingSupplierParty", "cbc:Note"]);
    expect(child(root, invoiceNs, "ID")).toBeUndefined();
  });

  it("resolves prefixes by scope, including redeclarations and the xml prefix", () => {
    const root = parseXml(
      `<a:root xmlns:a="urn:one" xmlns="urn:default"><a:item xml:lang="es"/><plain/><a:item xmlns:a="urn:two"><a:inner/></a:item><free xmlns=""/></a:root>`,
    );
    expect(root.ns).toBe("urn:one");
    const [first, plain, second, free] = elementsOf(root);
    expect(first.ns).toBe("urn:one");
    expect(attributeOf(first, "lang", "http://www.w3.org/XML/1998/namespace")).toBe("es");
    expect(plain.ns).toBe("urn:default");
    expect(second.ns).toBe("urn:two");
    expect(elementsOf(second)[0].ns).toBe("urn:two");
    expect(free.ns).toBe("");
    expect(childrenOf(root, "urn:one", "item")).toHaveLength(1);
    expect(root.attributes).toEqual([]);
  });

  it("decodes the five entities and character references", () => {
    const root = parseXml(`<r a="&quot;Ñ&quot; &amp; &#233;&#xE9;&#x1F600;">&lt;b&gt; &amp; &apos;x&apos; &#209;</r>`);
    expect(attributeOf(root, "a")).toBe('"Ñ" & éé😀');
    expect(textOf(root)).toBe("<b> & 'x' Ñ");
  });

  it("keeps CDATA as it is and joins it with the text around it", () => {
    const root = parseXml("<r>uno <![CDATA[<Invoice> & <cbc:ID/>]]> dos</r>");
    expect(textOf(root)).toBe("uno <Invoice> & <cbc:ID/> dos");
  });

  it("skips comments and processing instructions", () => {
    const root = parseXml(
      `<?xml version="1.0"?><?xml-stylesheet type="text/xsl" href="factura.xsl"?><!-- antes --><r><!-- dentro -->a<?pi datos?>b</r><!-- después -->`,
    );
    expect(textOf(root)).toBe("ab");
    expect(root.children).toEqual(["ab"]);
  });

  it("normalizes line breaks in text and spaces in attribute values", () => {
    const root = parseXml('<r a="uno\tdos\r\ntres">línea 1\r\nlínea 2\rlínea 3</r>');
    expect(attributeOf(root, "a")).toBe("uno dos tres");
    expect(textOf(root)).toBe("línea 1\nlínea 2\nlínea 3");
  });

  it("accepts a byte order mark and leading whitespace without a declaration", () => {
    expect(parseXml("﻿<?xml version='1.0'?><r/>").name).toBe("r");
    expect(parseXml("\n  <r/>\n").name).toBe("r");
  });

  it("parses large documents without recursion", () => {
    const lines = Array.from({ length: 20000 }, (_, index) => `<line n="${index}">${index}</line>`).join("");
    const root = parseXml(`<r>${lines}</r>`);
    expect(elementsOf(root)).toHaveLength(20000);
    expect(textOf(elementsOf(root)[19999])).toBe("19999");
  });

  it("walks descendants depth first", () => {
    const root = parseXml('<r><a><b id="1"/></a><b id="2"/></r>');
    expect(attributeOf(descendant(root, "", "b"), "id")).toBe("1");
    expect(descendant(root, "", "missing")).toBeUndefined();
    expect(descendant(undefined, "", "b")).toBeUndefined();
  });

  it("rejects document type definitions and entity declarations", () => {
    const laughs = `<?xml version="1.0"?>
<!DOCTYPE lolz [<!ENTITY lol "lol"><!ENTITY lol2 "&lol;&lol;&lol;&lol;">]>
<lolz>&lol2;</lolz>`;
    const error = failure(laughs);
    expect(error).toBeInstanceOf(XmlError);
    expect((error as XmlError).reason).toBe("doctype");
    expect(failure('<!DOCTYPE r SYSTEM "file:///etc/passwd"><r/>')).toBeInstanceOf(XmlError);
    expect((failure("<r>&lol;</r>") as XmlError).reason).toBe("syntax");
  });

  it.each([
    ["empty input", ""],
    ["only whitespace", "  \n "],
    ["unclosed root", "<r><a></a>"],
    ["mismatched end tag", "<r><a></b></r>"],
    ["end tag without start", "</r>"],
    ["two roots", "<r/><s/>"],
    ["text after the root", "<r/>texto"],
    ["non-breaking space after the root", "<r/> "],
    ["text before the root", "hola<r/>"],
    ["unknown entity", "<r>&nbsp;</r>"],
    ["unterminated reference", "<r>a & b</r>"],
    ["reference to a control character", "<r>&#1;</r>"],
    ["raw control character", "<r>\u0001</r>"],
    ["less-than inside an attribute", '<r a="<"/>'],
    ["unquoted attribute", "<r a=1/>"],
    ["repeated attribute", '<r a="1" a="2"/>'],
    ["repeated attribute through two prefixes", '<r xmlns:p="urn:x" xmlns:q="urn:x" p:a="1" q:a="2"/>'],
    ["attributes without space", '<r a="1"b="2"/>'],
    ["undeclared prefix", "<p:r/>"],
    ["undeclared attribute prefix", '<r p:a="1"/>'],
    ["double dash in a comment", "<r><!-- a -- b --></r>"],
    ["comment ending in a dash", "<r><!-- a ---></r>"],
    ["CDATA end in text", "<r>a ]]> b</r>"],
    ["unterminated CDATA", "<r><![CDATA[abc</r>"],
    ["CDATA outside the root", "<![CDATA[x]]><r/>"],
    ["declaration not at the start", ' <?xml version="1.0"?><r/>'],
    ["malformed declaration", '<?xml encoding="UTF-8"?><r/>'],
    ["unknown XML version", '<?xml version="2.0"?><r/>'],
    ["unterminated processing instruction", "<r><?pi </r>"],
    ["markup declaration", "<r><!ELEMENT r ANY></r>"],
    ["xmlns prefix declaration", '<r xmlns:xmlns="urn:x"/>'],
    ["xml prefix bound to another namespace", '<r xmlns:xml="urn:x"/>'],
    ["empty prefixed namespace", '<r xmlns:p=""/>'],
    ["name starting with a digit", "<1r/>"],
  ])("rejects %s", (_, xml) => {
    expect(failure(xml)).toBeInstanceOf(XmlError);
  });

  it("stops at a safe nesting depth", () => {
    const deep = `${"<a>".repeat(600)}${"</a>".repeat(600)}`;
    expect(failure(deep)).toBeInstanceOf(XmlError);
    const fine = `${"<a>".repeat(400)}${"</a>".repeat(400)}`;
    expect(parseXml(fine).name).toBe("a");
  });

  it("reports where the problem is", () => {
    const error = failure("<r>\n  <a>\n</r>") as XmlError;
    expect(error.position).toBe(10);
  });
});
