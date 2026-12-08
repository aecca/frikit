import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo veo un archivo GPX, KML o GeoJSON en un mapa?",
      answer:
        "Pulsa «Abrir archivo» o pega el código en el cuadro de texto, y la ruta se dibuja al instante. Pulsa un elemento para ver su nombre, su distancia o área y sus datos, y usa los botones + y − para acercar o alejar.",
    },
    {
      question: "¿Cómo convierto un GPX a KML, GeoJSON o CSV?",
      answer:
        "Abre el archivo y descárgalo con los botones GeoJSON, GPX, KML o CSV; el CSV trae una fila por punto con nombre, longitud, latitud, altura y hora. También puedes guardar el dibujo con «Descargar mapa SVG».",
    },
    {
      question: "¿Qué tan exactas son las distancias y las áreas?",
      answer:
        "Se calculan sobre el elipsoide WGS84, no sobre un mapa plano. Si una ruta tiene varios tramos, ves cada uno y el total, y las áreas descuentan los huecos de los polígonos. En archivos muy grandes el dibujo puede simplificarse, pero las medidas y descargas usan todos los puntos.",
    },
    {
      question: "¿Mi ruta se sube a algún servidor o usa mapas de internet?",
      answer:
        "No. El archivo se lee y se dibuja en tu navegador, sin enviarse a ningún servidor. El mapa no carga fondos de internet: ves tus puntos, líneas y polígonos sobre una cuadrícula con latitud y longitud.",
    },
  ],
  pt: [
    {
      question: "Como vejo um arquivo GPX, KML ou GeoJSON no mapa?",
      answer:
        "Clique em «Abrir arquivo» ou cole o código na caixa de texto, e a rota é desenhada na hora. Clique em um elemento para ver o nome, a distância ou área e os dados, e use os botões + e − para aproximar ou afastar.",
    },
    {
      question: "Como converto GPX para KML, GeoJSON ou CSV?",
      answer:
        "Abra o arquivo e baixe com os botões GeoJSON, GPX, KML ou CSV; o CSV traz uma linha por ponto com nome, longitude, latitude, altitude e hora. Você também pode salvar o desenho com «Baixar mapa SVG».",
    },
    {
      question: "Qual é a precisão das distâncias e das áreas?",
      answer:
        "São calculadas sobre o elipsoide WGS84, não sobre um mapa plano. Se uma rota tem vários trechos, você vê cada um e o total, e as áreas descontam os buracos dos polígonos. Em arquivos muito grandes o desenho pode ser simplificado, mas medidas e downloads usam todos os pontos.",
    },
    {
      question: "Minha rota é enviada para algum servidor ou usa mapas da internet?",
      answer:
        "Não. O arquivo é lido e desenhado no seu navegador, sem ser enviado a nenhum servidor. O mapa não carrega fundos da internet: você vê seus pontos, linhas e polígonos sobre uma grade com latitude e longitude.",
    },
  ],
  en: [
    {
      question: "How do I view a GPX, KML or GeoJSON file on a map?",
      answer:
        "Press “Open file” or paste the code into the text box, and the route is drawn right away. Click a feature to see its name, distance or area and data, and use the + and − buttons to zoom in or out.",
    },
    {
      question: "How do I convert GPX to KML, GeoJSON or CSV?",
      answer:
        "Open the file and download it with the GeoJSON, GPX, KML or CSV buttons; the CSV has one row per point with name, longitude, latitude, elevation and time. You can also save the drawing with “Download SVG map”.",
    },
    {
      question: "How accurate are the distances and areas?",
      answer:
        "They're measured on the WGS84 ellipsoid, not on a flat map. If a route has several segments, you see each one and the total, and areas leave out polygon holes. Very large files may be drawn with fewer points, but measurements and downloads use all of them.",
    },
    {
      question: "Is my route uploaded, or does the map load anything from the internet?",
      answer:
        "No. The file is read and drawn in your browser and never sent to a server. The map loads no background from the internet: you see your points, lines and polygons on a latitude and longitude grid.",
    },
  ],
};
