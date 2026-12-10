import type { FaqItem } from "./faq";
import type { Lang } from "./paths";
import type { Category, ToolId, ToolInfo } from "./types";

const categoryFaqs: Record<Lang, Record<Category, FaqItem[]>> = {
  es: {
    pdf: [
      {
        question: "¿Mis archivos PDF se suben a algún servidor?",
        answer: "No. Todo el procesamiento (unir, comprimir, firmar, editar o proteger PDF) ocurre localmente dentro de tu navegador sin enviar archivos a internet.",
      },
      {
        question: "¿Funciona con PDFs grandes o sin conexión a internet?",
        answer: "Sí. Una vez cargada la página, puedes trabajar incluso sin conexión. Si un PDF es muy pesado para tu equipo, frikit muestra una alerta preventiva de memoria.",
      },
      {
        question: "¿Puedo encadenar varios pasos en un mismo PDF?",
        answer: "Sí. Al exportar cualquier PDF puedes enviarlo con un clic a otra herramienta (por ejemplo, unir → comprimir → firmar o proteger con contraseña).",
      },
    ],
    images: [
      {
        question: "¿Pierdo calidad al comprimir, recortar o convertir imágenes?",
        answer: "Tú controlas el nivel de calidad y ves la vista previa antes de descargar. Además puedes comparar antes y después en herramientas como quitar fondo o ampliar con IA.",
      },
      {
        question: "¿Las herramientas de IA para imágenes requieren cuenta o GPU?",
        answer: "No necesitas cuenta. Los modelos ligeros se descargan una sola vez en tu navegador y usan WebGPU si está disponible o WebAssembly en cualquier equipo.",
      },
      {
        question: "¿Qué formatos de imagen son compatibles?",
        answer: "Trabaja con JPG, PNG, WebP, AVIF, HEIC (fotos de iPhone) y SVG, con descarga individual o en paquete ZIP para lotes.",
      },
    ],
    media: [
      {
        question: "¿Cuánto tarda en procesar un video o audio en el navegador?",
        answer: "Cortar, unir o quitar audio suele ser casi instantáneo mediante copia directa de pistas; comprimir, convertir o transcribir depende de la duración y tu procesador.",
      },
      {
        question: "¿Puedo transcribir audio o video y bajar subtítulos SRT/VTT?",
        answer: "Sí. La herramienta de transcripción usa un modelo Whisper local y permite copiar el texto o descargar subtítulos en formato TXT, SRT y VTT.",
      },
      {
        question: "¿Se sube mi grabación de voz o pantalla a la nube?",
        answer: "Nunca. Tanto las grabaciones como los cortes y conversiones se procesan íntegramente en la memoria local de tu navegador.",
      },
    ],
    text: [
      {
        question: "¿Mis textos o documentos privados salen de mi equipo?",
        answer: "No. El conteo de palabras, comparación de textos, limpieza, OCR y editor Markdown/LaTeX se ejecutan 100% en tu navegador.",
      },
      {
        question: "¿Puedo extraer texto de una foto o captura de pantalla?",
        answer: "Sí. La herramienta Imagen a texto ejecuta un modelo OCR ligero localmente para reconocer texto en español, portugués e inglés sin subir la imagen.",
      },
      {
        question: "¿El editor Markdown admite fórmulas LaTeX y exportación a PDF?",
        answer: "Sí, incluye vista previa en vivo con ecuaciones KaTeX, descarga en Markdown/HTML y exportación lista para imprimir o guardar en PDF.",
      },
    ],
    data: [
      {
        question: "¿Puedo abrir hojas CSV o Excel grandes sin subirlas?",
        answer: "Sí. El visor de CSV y Excel, el gestor ZIP, el conversor JSON/YAML/TOML y el formateador SQL corren directo en tu navegador sin enviar datos externos.",
      },
      {
        question: "¿Qué conversiones de datos estructurados soporta?",
        answer: "Puedes convertir entre CSV y JSON, transformar configuraciones entre JSON, YAML y TOML con detección automática, y formatear o minificar consultas SQL.",
      },
      {
        question: "¿Se conservan acentos y caracteres especiales en CSV y SQL?",
        answer: "Sí. Todos los archivos se leen y exportan en UTF-8 para mantener tildes, eñes y símbolos intactos.",
      },
    ],
    calculators: [
      {
        question: "¿Las calculadoras funcionan sin conexión a internet?",
        answer: "Sí, salvo el conversor de monedas, que necesita internet para traer el tipo de cambio. Las demás funcionan sin conexión una vez abierta la página.",
      },
      {
        question: "¿La calculadora de días hábiles incluye los feriados?",
        answer: "Sí, los feriados nacionales de Perú, México, Colombia, Argentina, Chile, Ecuador, Brasil y Uruguay, revisados con fuentes oficiales. No incluye los regionales ni los locales.",
      },
      {
        question: "¿Puedo elegir la tasa de IVA o IGV de mi país?",
        answer: "Sí. Incluye tasas rápidas por país y también te permite escribir cualquier porcentaje personalizado.",
      },
    ],
    documents: [
      {
        question: "¿Los validadores de RUC, RFC, CURP, CPF o NIT consultan bases externas?",
        answer: "No. Validan estructura, fechas y dígito verificador con los algoritmos oficiales directamente en tu dispositivo, sin guardar ni enviar ningún número.",
      },
      {
        question: "¿Puedo crear cotizaciones o recibos en PDF con mi logo?",
        answer: "Sí. Puedes cargar tu logo, elegir moneda e impuesto (IGV/IVA), agregar conceptos y descargar un PDF limpio listo para enviar o firmar.",
      },
      {
        question: "¿El visor de facturas XML sirve para comprobantes electrónicos?",
        answer:
          "Sí, lee localmente los XML de Perú y Colombia (UBL), México (CFDI), Brasil (NF-e), Chile (DTE) y Ecuador (SRI) para visualizarlos y generar una versión imprimible en PDF.",
      },
    ],
    generators: [
      {
        question: "¿Los códigos QR y enlaces de WhatsApp caducan o tienen seguimiento?",
        answer: "No. Se generan códigos QR estáticos y enlaces directos wa.me sin acortadores intermedios, sin anuncios y que nunca expiran.",
      },
      {
        question: "¿Las contraseñas generadas son criptográficamente seguras?",
        answer: "Sí. Utilizan la API Web Crypto (`crypto.getRandomValues`) del navegador y nunca se almacenan ni se transmiten.",
      },
      {
        question: "¿En qué formatos puedo descargar códigos QR y de barras?",
        answer: "Puedes descargarlos en PNG de alta resolución para pantalla o en vector SVG nítido para impresión.",
      },
    ],
    dev: [
      {
        question: "¿Es seguro pegar tokens JWT, JSON o claves en estas herramientas?",
        answer: "Sí. Todo el análisis, formateo, codificación Base64/URL, regex y cálculo de hashes se ejecuta exclusivamente en tu navegador sin peticiones de red.",
      },
      {
        question: "¿Las herramientas de desarrollo funcionan offline?",
        answer: "Sí. Una vez abierta la aplicación, puedes usar formateador JSON, decodificador JWT, probador de regex, hashes y timestamps sin internet.",
      },
      {
        question: "¿Puedo copiar o descargar el resultado con un clic?",
        answer: "Sí, cada utilidad ofrece copiado directo al portapapeles y descarga en archivo cuando aplica.",
      },
    ],
  },
  pt: {
    pdf: [
      {
        question: "Meus arquivos PDF são enviados para algum servidor?",
        answer: "Não. Todo o processamento (juntar, comprimir, assinar, editar ou proteger PDF) acontece localmente no seu navegador sem enviar arquivos pela internet.",
      },
      {
        question: "Funciona com PDFs grandes ou sem conexão com a internet?",
        answer: "Sim. Depois de carregada a página, você pode trabalhar mesmo offline. Se um arquivo exigir muita memória, o frikit exibe um alerta preventivo.",
      },
      {
        question: "Posso encadear várias etapas no mesmo PDF?",
        answer: "Sim. Ao exportar um PDF, você pode enviá-lo com um clique para outra ferramenta (como juntar → comprimir → assinar ou proteger).",
      },
    ],
    images: [
      {
        question: "Perco qualidade ao comprimir, cortar ou converter imagens?",
        answer: "Você controla a qualidade e vê a prévia antes de baixar. Também pode comparar antes e depois em ferramentas como remover fundo ou ampliar com IA.",
      },
      {
        question: "As ferramentas de IA para imagens exigem conta ou placa de vídeo?",
        answer: "Não precisa de conta. Os modelos leves são baixados uma única vez no navegador e usam WebGPU quando disponível ou WebAssembly em qualquer computador.",
      },
      {
        question: "Quais formatos de imagem são aceitos?",
        answer: "Suporta JPG, PNG, WebP, AVIF, HEIC (fotos de iPhone) e SVG, com download individual ou em arquivo ZIP para lotes.",
      },
    ],
    media: [
      {
        question: "Quanto tempo leva para processar um vídeo ou áudio no navegador?",
        answer: "Cortar, juntar ou remover áudio costuma ser quase instantâneo; comprimir, converter ou transcrever depende da duração e do seu dispositivo.",
      },
      {
        question: "Posso transcrever áudio ou vídeo e baixar legendas SRT/VTT?",
        answer: "Sim. A transcrição roda o modelo Whisper localmente e permite copiar o texto ou baixar legendas em TXT, SRT e VTT.",
      },
      {
        question: "Minhas gravações de voz ou tela vão para a nuvem?",
        answer: "Nunca. Gravações, cortes e conversões acontecem integralmente na memória local do seu navegador.",
      },
    ],
    text: [
      {
        question: "Meus textos ou documentos saem do meu computador?",
        answer: "Não. Contador de palavras, comparação de textos, limpeza, OCR e editor Markdown/LaTeX rodam 100% no seu navegador.",
      },
      {
        question: "Posso extrair texto de uma foto ou captura de tela?",
        answer: "Sim. A ferramenta Imagem para texto executa um modelo OCR leve localmente para reconhecer texto sem enviar a imagem.",
      },
      {
        question: "O editor Markdown aceita fórmulas LaTeX e exportação em PDF?",
        answer: "Sim, conta com prévia ao vivo em KaTeX, download em Markdown/HTML e impressão direta para salvar em PDF.",
      },
    ],
    data: [
      {
        question: "Posso abrir planilhas CSV ou Excel grandes sem enviá-las?",
        answer: "Sim. O visualizador CSV/Excel, arquivos ZIP, conversor JSON/YAML/TOML e formatador SQL funcionam localmente no navegador.",
      },
      {
        question: "Quais conversões de dados estruturados estão disponíveis?",
        answer: "Você pode converter entre CSV e JSON, transformar JSON, YAML e TOML com detecção automática e formatar ou minificar consultas SQL.",
      },
      {
        question: "Acentos e caracteres especiais são preservados?",
        answer: "Sim. Todos os arquivos são processados em UTF-8 para manter acentos e símbolos intactos.",
      },
    ],
    calculators: [
      {
        question: "As calculadoras funcionam sem internet?",
        answer: "Sim, exceto o conversor de moedas, que precisa de internet para buscar a cotação. As demais funcionam sem conexão depois que a página abre.",
      },
      {
        question: "A calculadora de dias úteis inclui feriados?",
        answer: "Sim, os feriados nacionais do Brasil, Peru, México, Colômbia, Argentina, Chile, Equador e Uruguai, conferidos com fontes oficiais. Não inclui os estaduais nem os municipais.",
      },
      {
        question: "Posso informar uma alíquota de imposto personalizada?",
        answer: "Sim. Você pode escolher alíquotas prontas por país ou digitar qualquer percentual.",
      },
    ],
    documents: [
      {
        question: "Os validadores de CPF, CNPJ, RUC ou RFC consultam bases externas?",
        answer: "Não. Eles validam formato e dígitos verificadores com os algoritmos oficiais no seu dispositivo, sem armazenar nem enviar nenhum número.",
      },
      {
        question: "Posso criar orçamentos ou recibos em PDF com meu logotipo?",
        answer: "Sim. Adicione seu logotipo, escolha moeda e imposto, inclua itens e baixe um PDF limpo pronto para enviar ou assinar.",
      },
      {
        question: "O leitor de nota fiscal XML funciona localmente?",
        answer: "Sim, lê arquivos XML localmente no navegador e gera uma versão limpa pronta para impressão ou PDF.",
      },
    ],
    generators: [
      {
        question: "Os códigos QR e links do WhatsApp expiram ou têm rastreamento?",
        answer: "Não. São códigos QR estáticos e links diretos wa.me sem encurtadores, sem anúncios e que nunca expiram.",
      },
      {
        question: "As senhas geradas são criptograficamente seguras?",
        answer: "Sim. Usam a API Web Crypto (`crypto.getRandomValues`) do navegador e nunca são salvas ou transmitidas.",
      },
      {
        question: "Em quais formatos posso baixar QR codes e códigos de barras?",
        answer: "Você pode baixar em PNG de alta resolução para tela ou em SVG vetorial para impressão.",
      },
    ],
    dev: [
      {
        question: "É seguro colar tokens JWT, JSON ou chaves nessas ferramentas?",
        answer: "Sim. Toda formatação, decodificação JWT, Base64, regex e cálculo de hash ocorre exclusivamente no seu navegador sem requisições externas.",
      },
      {
        question: "As ferramentas de programação funcionam offline?",
        answer: "Sim. Depois de carregado, o frikit funciona sem conexão para JSON, JWT, regex, hashes e timestamps.",
      },
      {
        question: "Posso copiar ou baixar os resultados rapidamente?",
        answer: "Sim, todas as ferramentas têm cópia em um clique e download quando aplicável.",
      },
    ],
  },
  en: {
    pdf: [
      {
        question: "Are my PDF files uploaded to a server?",
        answer: "No. Every PDF action (merge, compress, edit, sign, compare, or protect) runs locally inside your browser with zero file uploads.",
      },
      {
        question: "Does it work with large PDFs or offline?",
        answer: "Yes. Once loaded, frikit works offline. If a large file approaches your device memory limit, a preventive memory alert lets you know first.",
      },
      {
        question: "Can I chain multiple actions on the same PDF?",
        answer: "Yes. After exporting any PDF, you can pass it directly to another tool in one click (e.g., merge → compress → sign or password-protect).",
      },
    ],
    images: [
      {
        question: "Will I lose quality when compressing, cropping, or converting images?",
        answer: "You control output quality and see a live preview before saving, including before/after split comparisons on AI tools.",
      },
      {
        question: "Do the local AI image tools require an account or dedicated GPU?",
        answer: "No account needed. Compact ONNX models download once into browser cache and run on WebGPU when available or WebAssembly on any device.",
      },
      {
        question: "Which image formats are supported?",
        answer: "JPG, PNG, WebP, AVIF, HEIC (iPhone photos), and SVG — with single-file or ZIP batch downloads.",
      },
    ],
    media: [
      {
        question: "How fast does browser video and audio processing run?",
        answer: "Trimming, merging, and muting often finish almost instantly via stream copy; re-encoding, GIF export, and transcription depend on length and CPU.",
      },
      {
        question: "Can I transcribe video or audio and export SRT/VTT subtitles?",
        answer: "Yes. Audio transcription runs Whisper locally in your browser and exports plain text, SRT, and WebVTT subtitle files.",
      },
      {
        question: "Are screen or voice recordings ever uploaded?",
        answer: "Never. Recordings, trims, noise removal, and conversions stay strictly in your browser memory.",
      },
    ],
    text: [
      {
        question: "Do my private notes or documents leave my device?",
        answer: "No. Word counting, text diffing, cleanup, image OCR, and Markdown/LaTeX editing run 100% client-side.",
      },
      {
        question: "Can I extract text from photos or screenshots?",
        answer: "Yes. Image to Text runs a lightweight local OCR model supporting Spanish, Portuguese, and English without uploading images.",
      },
      {
        question: "Does the Markdown editor support LaTeX math and PDF export?",
        answer: "Yes, with live KaTeX math preview, Markdown/HTML export, and clean print-to-PDF output.",
      },
    ],
    data: [
      {
        question: "Can I inspect CSV or Excel spreadsheets without uploading them?",
        answer: "Yes. The CSV/Excel viewer, ZIP archive tool, JSON/YAML/TOML converter, and SQL formatter all run locally inside your browser.",
      },
      {
        question: "Which structured data formats can I convert?",
        answer: "Convert CSV and JSON, switch configurations between JSON, YAML, and TOML with auto-detection, and format or minify SQL queries.",
      },
      {
        question: "Are UTF-8 accents and special characters preserved?",
        answer: "Yes. Files are read and exported in UTF-8 so accented letters and symbols remain intact.",
      },
    ],
    calculators: [
      {
        question: "Do the calculators work offline?",
        answer: "Yes, except the currency converter, which needs internet to fetch exchange rates. The rest keep working offline once the page has loaded.",
      },
      {
        question: "Does the business days calculator include public holidays?",
        answer: "Yes, the national holidays of Peru, Mexico, Colombia, Argentina, Chile, Ecuador, Brazil and Uruguay, checked against official sources. Regional and local holidays are not included.",
      },
      {
        question: "Can I enter a custom tax or VAT rate?",
        answer: "Yes. Pick a country preset or type any custom percentage.",
      },
    ],
    documents: [
      {
        question: "Do tax and ID validators query external government databases?",
        answer: "No. They verify official structure, dates, and check digits locally using public algorithms without storing or transmitting any number.",
      },
      {
        question: "Can I create PDF quotes and invoices with my own logo?",
        answer: "Yes. Upload your logo, choose currency and tax percentage, add line items, and download a crisp vector PDF ready to sign or send.",
      },
      {
        question: "Does the XML invoice viewer work offline?",
        answer:
          "Yes, it parses UBL, CFDI, NF-e, Chilean DTE and Ecuadorian SRI invoice XML files locally and exports clean printable PDFs. Only the SBS exchange rate for Peruvian invoices in dollars needs a connection.",
      },
    ],
    generators: [
      {
        question: "Do generated QR codes or WhatsApp links expire or track clicks?",
        answer: "No. QR codes are static and WhatsApp links point directly to wa.me with no middleman redirects, ads, or expiration.",
      },
      {
        question: "Are generated passwords cryptographically secure?",
        answer: "Yes. They use the browser Web Crypto API (`crypto.getRandomValues`) and are never logged or sent anywhere.",
      },
      {
        question: "Which formats can I download for QR codes and barcodes?",
        answer: "Download high-resolution PNG for screens or crisp vector SVG for print.",
      },
    ],
    dev: [
      {
        question: "Is it safe to paste JWT tokens, JSON payloads, or hashes here?",
        answer: "Yes. JSON formatting, JWT decoding, Base64/URL encoding, regex testing, and hashing execute purely in your browser with zero network calls.",
      },
      {
        question: "Do developer tools work without internet?",
        answer: "Yes. Once loaded, every dev utility continues working offline.",
      },
      {
        question: "Can I copy or download formatted output in one click?",
        answer: "Yes, each tool includes one-click copy and file download where applicable.",
      },
    ],
  },
};

const validators: ToolId[] = ["ruc", "rfc", "curp", "clabe", "cuit", "cbu", "nit", "rut", "cedula-ec", "ci-uy", "cpf", "cnpj"];

export const shownOn: Record<Category, readonly (readonly ToolId[])[]> = {
  pdf: [[], [], []],
  images: [[], ["image-upscale"], []],
  media: [[], ["audio-transcribe"], []],
  text: [[], ["image-to-text"], ["markdown-latex"]],
  data: [[], [], []],
  calculators: [[], ["business-days"], ["vat-calculator"]],
  documents: [validators, ["invoice-generator"], ["invoice-xml"]],
  generators: [["qr-code", "whatsapp-link"], ["password-generator"], ["qr-code", "barcode-generator"]],
  dev: [["jwt-decoder", "base64", "hash-generator"], ["jwt-decoder", "regex-tester", "hash-generator", "timestamp-converter"], []],
};

const sendsAddress: readonly ToolId[] = ["seo-preview", "site-inspector"];

const ownFiles = import.meta.glob<Record<Lang, FaqItem[]>>("../tools/*/faqs.ts", { eager: true, import: "faqs" });

export const ownFaqs = new Map(Object.entries(ownFiles).map(([path, faqs]) => [path.split("/").at(-2) ?? "", faqs]));

function opening(lang: Lang, tool: ToolInfo, name: string, description: string): FaqItem {
  if (tool.input) {
    if (lang === "es") {
      return {
        question: `¿Cómo usar ${name} sin subir archivos a internet?`,
        answer: `${description} Solo abre o pega tu contenido aquí: todo se procesa localmente en tu navegador, gratis, sin registro y sin marcas de agua.`,
      };
    }
    if (lang === "pt") {
      return {
        question: `Como usar ${name} sem enviar arquivos para a internet?`,
        answer: `${description} Basta abrir ou colar seu conteúdo aqui: tudo é processado localmente no navegador, grátis, sem cadastro e sem marcas d'água.`,
      };
    }
    return {
      question: `How does ${name} work without uploading files?`,
      answer: `${description} Open or paste your content right here — everything runs locally in your browser, free, with no sign-up or watermarks.`,
    };
  }
  const sends = sendsAddress.includes(tool.id);
  if (lang === "es") {
    return {
      question: `¿Necesito registrarme para usar ${name}?`,
      answer: `No, es gratis y no pide cuenta. ${description} ${sends ? "Para revisar el sitio, frikit consulta la dirección que escribes." : "Lo que escribes se queda en tu navegador."}`,
    };
  }
  if (lang === "pt") {
    return {
      question: `Preciso me cadastrar para usar ${name}?`,
      answer: `Não, é grátis e não pede conta. ${description} ${sends ? "Para analisar o site, o frikit consulta o endereço que você digita." : "O que você digita fica no seu navegador."}`,
    };
  }
  return {
    question: `Do I need an account to use ${name}?`,
    answer: `No, it's free and needs no sign-up. ${description} ${sends ? "To check the site, frikit fetches the address you type." : "What you type stays in your browser."}`,
  };
}

export function faqsForCategory(lang: Lang, category: Category): FaqItem[] {
  return categoryFaqs[lang][category];
}

export function faqsForTool(lang: Lang, tool: ToolInfo, name: string, description: string): FaqItem[] {
  const own = ownFaqs.get(tool.id);
  if (own) return own[lang];
  const about = categoryFaqs[lang][tool.category].filter((_, index) => shownOn[tool.category][index]?.includes(tool.id));
  return [opening(lang, tool, name, description), ...about];
}
