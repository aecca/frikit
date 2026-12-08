import type { Country } from "~/lib/country";

export type Amount = { value: number; unit: "KB" | "MB" };

export type Photo = {
  ratio: readonly [number, number];
  width?: number;
  height?: number;
  shortest?: number;
  longest?: number;
  min?: Amount;
  max: Amount;
  dpi?: number;
  compression?: number;
};

export type Region = Country | "US";

export type Rules = {
  country?: Region;
  formats: readonly string[];
  perFile?: Amount;
  total?: Amount;
  files?: number;
  single?: boolean;
  separate?: boolean;
  zip?: Amount;
  photo?: Photo;
  plainNames?: boolean;
};

export type Procedure = Rules & { country: Region; sources: readonly string[] };

export const procedureIds = [
  "pe-sunat-mesa-partes",
  "pe-sunat-devolucion",
  "pe-sunedu-foto",
  "pe-pj-mesa-partes",
  "mx-sat-devolucion",
  "mx-condusef-queja",
  "co-visa-foto",
  "co-visa-documentos",
  "br-receita-ecac",
  "ar-arca-presentaciones",
  "cl-migraciones-residencia",
  "us-visa-foto",
] as const;

export type ProcedureId = (typeof procedureIds)[number];

const kb = (value: number): Amount => ({ value, unit: "KB" });
const mb = (value: number): Amount => ({ value, unit: "MB" });

const visaForm = "https://tramitesmre.cancilleria.gov.co/tramites/enlinea/solicitarVisaIE.xhtml";

export const procedures: Record<ProcedureId, Procedure> = {
  "pe-sunat-mesa-partes": {
    country: "PE",
    sources: ["https://ww1.sunat.gob.pe/ol-at-ittramitedoc/registro/iniciar"],
    formats: ["pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "jpg", "jpeg", "xml", "txt", "xple"],
    perFile: mb(30),
    files: 99,
  },
  "pe-sunat-devolucion": {
    country: "PE",
    sources: ["https://personas.sunat.gob.pe/devoluciones/devolucion-impuestos"],
    formats: ["pdf"],
    perFile: mb(2),
    single: true,
  },
  "pe-sunedu-foto": {
    country: "PE",
    sources: ["https://siucarne.sunedu.gob.pe/carne/validacion"],
    formats: ["jpg", "jpeg"],
    photo: { ratio: [5, 6], width: 240, height: 288, min: kb(4), max: kb(50), dpi: 300 },
  },
  "pe-pj-mesa-partes": {
    country: "PE",
    sources: ["https://casillas.pj.gob.pe/doc/Manual_usuario_MPE.pdf", "https://busquedas.elperuano.pe/dispositivo/NL/2289531-1"],
    formats: ["pdf"],
    total: mb(30),
  },
  "mx-sat-devolucion": {
    country: "MX",
    sources: [
      "https://wwwmat.sat.gob.mx/cs/Satellite?blobcol=urldata&blobkey=id&blobtable=MungoBlobs&blobwhere=1461176478731&ssbinary=true",
    ],
    formats: ["pdf"],
    zip: mb(4),
  },
  "mx-condusef-queja": {
    country: "MX",
    sources: [
      "https://tramites.condusef.gob.mx/QuejaElectronica/registro.php?ban=true",
      "https://tramites.condusef.gob.mx/QuejaElectronica/avisos/Guia_QE.pdf",
    ],
    formats: ["pdf"],
    perFile: mb(7),
    files: 3,
  },
  "co-visa-foto": {
    country: "CO",
    sources: [visaForm],
    formats: ["jpg", "jpeg"],
    photo: { ratio: [3, 4], longest: 1200, max: kb(495) },
  },
  "co-visa-documentos": {
    country: "CO",
    sources: [visaForm],
    formats: ["pdf"],
    total: mb(5),
    separate: true,
  },
  "br-receita-ecac": {
    country: "BR",
    sources: [
      "https://www.gov.br/receitafederal/pt-br/centrais-de-conteudo/publicacoes/manuais/manual-do-e-processo/manual-do-e-processo-2022-02",
      "https://www.gov.br/receitafederal/pt-br/assuntos/processos-digitais/juntada",
    ],
    formats: ["pdf"],
    perFile: mb(15),
    total: mb(150),
    files: 14,
    separate: true,
    plainNames: true,
  },
  "ar-arca-presentaciones": {
    country: "AR",
    sources: [
      "https://servicioscf.afip.gob.ar/publico/abc/ABCpaso2.aspx?id_nivel1=2705&id_nivel2=2706&p=Preguntas+frecuentes",
      "https://biblioteca.afip.gob.ar/pdfp/RG_4503_19_A2.pdf",
    ],
    formats: ["pdf", "doc", "docx", "xls", "xlsx", "jpg", "jpeg", "png", "bmp", "gif", "tiff", "tif", "dwf"],
    total: mb(30),
  },
  "cl-migraciones-residencia": {
    country: "CL",
    sources: ["https://tramites.extranjeria.gob.cl/tramites/ver_ficha/244"],
    formats: ["pdf"],
    perFile: mb(2),
  },
  "us-visa-foto": {
    country: "US",
    sources: ["https://py.usembassy.gov/visas-para-no-inmigrantes/", "https://be.usembassy.gov/photos/"],
    formats: ["jpg", "jpeg"],
    photo: { ratio: [1, 1], shortest: 600, longest: 1200, max: kb(240), compression: 20 },
  },
};

export function maxBytes(amount: Amount) {
  return amount.value * (amount.unit === "MB" ? 1_000_000 : 1_000);
}

export function minBytes(amount: Amount) {
  return amount.value * (amount.unit === "MB" ? 1_048_576 : 1_024);
}
