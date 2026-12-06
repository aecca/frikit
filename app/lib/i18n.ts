import type { Lang } from "./paths";
import type { Category } from "./types";

type Strings = {
  homeTitle: string;
  homeSubtitle: string;
  homeDescription: string;
  search: string;
  clearSearch: string;
  noResults: string;
  privacy: string;
  related: string;
  language: string;
  footer: string;
  credits: string;
  notFound: string;
  error: string;
  goHome: string;
  copy: string;
  copied: string;
  offline: string;
  offlineHint: string;
  toolFailed: string;
  retry: string;
  working: string;
  newTab: string;
  continueWith: string;
  launcher: string;
  launcherTouch: string;
  chooseFile: string;
  dropToSee: string;
  orChoose: [string, string, string];
  sections: string;
  categories: Record<Category, string>;
};

export const ui: Record<Lang, Strings> = {
  es: {
    homeTitle: "Herramientas gratis en tu navegador",
    homeSubtitle: "Código abierto. Tus archivos no salen de tu equipo.",
    homeDescription:
      "Herramientas gratis que funcionan en tu navegador: PDF, imágenes, video, audio, texto, calculadoras y documentos de Latinoamérica. Código abierto y sin subir tus archivos.",
    search: "Buscar herramientas",
    clearSearch: "Borrar búsqueda",
    noResults: "No encontramos nada con esa búsqueda.",
    privacy: "Todo ocurre en tu navegador: nada se sube a internet.",
    related: "Más herramientas",
    language: "Idioma",
    footer: "Código abierto bajo AGPL-3.0",
    credits: "Créditos y licencias",
    notFound: "No encontramos esta página",
    error: "Algo salió mal",
    goHome: "Ir al inicio",
    copy: "Copiar",
    copied: "Copiado",
    offline: "Sin conexión",
    offlineHint: "Cada herramienta queda guardada la primera vez que la abres con internet.",
    toolFailed: "No se pudo abrir esta herramienta. Revisa tu conexión e inténtalo de nuevo.",
    retry: "Reintentar",
    working: "Procesando",
    newTab: "(se abre en otra pestaña)",
    continueWith: "Seguir con",
    launcher: "Busca una herramienta o suelta un archivo",
    launcherTouch: "Busca una herramienta",
    chooseFile: "Elegir archivo",
    dropToSee: "Suelta el archivo para ver qué puedes hacer con él",
    orChoose: ["o ", "elige un archivo", " para ver qué puedes hacer con él"],
    sections: "Categorías",
    categories: {
      pdf: "PDF",
      images: "Imágenes",
      media: "Video y audio",
      text: "Texto",
      calculators: "Calculadoras",
      documents: "Documentos",
      generators: "Generadores",
      dev: "Programación",
    },
  },
  pt: {
    homeTitle: "Ferramentas grátis no seu navegador",
    homeSubtitle: "Código aberto. Seus arquivos não saem do seu dispositivo.",
    homeDescription:
      "Ferramentas grátis que funcionam no seu navegador: PDF, imagens, vídeo, áudio, texto, calculadoras e documentos da América Latina. Código aberto e sem enviar seus arquivos.",
    search: "Buscar ferramentas",
    clearSearch: "Limpar busca",
    noResults: "Não encontramos nada com essa busca.",
    privacy: "Tudo acontece no seu navegador: nada é enviado.",
    related: "Mais ferramentas",
    language: "Idioma",
    footer: "Código aberto sob AGPL-3.0",
    credits: "Créditos e licenças",
    notFound: "Página não encontrada",
    error: "Algo deu errado",
    goHome: "Ir para o início",
    copy: "Copiar",
    copied: "Copiado",
    offline: "Sem conexão",
    offlineHint: "Cada ferramenta fica salva na primeira vez que você a abre com internet.",
    toolFailed: "Não foi possível abrir esta ferramenta. Verifique sua conexão e tente de novo.",
    retry: "Tentar de novo",
    working: "Processando",
    newTab: "(abre em outra aba)",
    continueWith: "Continuar com",
    launcher: "Busque uma ferramenta ou solte um arquivo",
    launcherTouch: "Busque uma ferramenta",
    chooseFile: "Escolher arquivo",
    dropToSee: "Solte o arquivo para ver o que dá para fazer com ele",
    orChoose: ["ou ", "escolha um arquivo", " para ver o que dá para fazer com ele"],
    sections: "Categorias",
    categories: {
      pdf: "PDF",
      images: "Imagens",
      media: "Vídeo e áudio",
      text: "Texto",
      calculators: "Calculadoras",
      documents: "Documentos",
      generators: "Geradores",
      dev: "Programação",
    },
  },
  en: {
    homeTitle: "Free tools in your browser",
    homeSubtitle: "Open source. Your files never leave your device.",
    homeDescription:
      "Free tools that run in your browser: PDF, images, video, audio, text, calculators and Latin American documents. Open source, and your files are never uploaded.",
    search: "Search tools",
    clearSearch: "Clear search",
    noResults: "Nothing matches that search.",
    privacy: "Everything runs in your browser: nothing is uploaded.",
    related: "More tools",
    language: "Language",
    footer: "Open source under AGPL-3.0",
    credits: "Credits and licenses",
    notFound: "Page not found",
    error: "Something went wrong",
    goHome: "Go home",
    copy: "Copy",
    copied: "Copied",
    offline: "You're offline",
    offlineHint: "Each tool is saved the first time you open it with a connection.",
    toolFailed: "This tool couldn't open. Check your connection and try again.",
    retry: "Try again",
    working: "Working",
    newTab: "(opens in a new tab)",
    continueWith: "Continue with",
    launcher: "Search for a tool or drop a file",
    launcherTouch: "Search for a tool",
    chooseFile: "Choose a file",
    dropToSee: "Drop the file to see what you can do with it",
    orChoose: ["or ", "choose a file", " to see what you can do with it"],
    sections: "Categories",
    categories: {
      pdf: "PDF",
      images: "Images",
      media: "Video and audio",
      text: "Text",
      calculators: "Calculators",
      documents: "Documents",
      generators: "Generators",
      dev: "Developers",
    },
  },
};

export const langNames: Record<Lang, string> = { es: "Español", pt: "Português", en: "English" };
