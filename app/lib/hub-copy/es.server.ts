import type { HubCopy } from "./types";

export const es: HubCopy = {
  home: {
    title: "frikit: herramientas online gratis, sin subir archivos",
    description:
      "Herramientas gratis que funcionan en tu navegador: PDF, imágenes, video, audio, texto, calculadoras y documentos de Latinoamérica. Sin subir tus archivos.",
  },
  formats: {
    jpg: {
      title: "JPG: convierte, comprime y edita fotos gratis",
      description:
        "Herramientas gratis para JPG: JPG a PDF, PDF a JPG, comprimir, recortar, cambiar tamaño y quitar fondo. Sin cuentas y sin subir tus fotos.",
      h1: "Herramientas para fotos JPG",
      lead: "Pasa fotos JPG a PDF, bájales el peso, recórtalas o quítales el fondo. Todo pasa en tu navegador, así que tus fotos no se suben a ningún lado.",
      faqs: [
        {
          question: "¿Mis fotos se suben a algún servidor?",
          answer:
            "No. frikit trabaja con tus fotos dentro de tu navegador, así que nunca salen de tu equipo. Una vez abierta la página, también funciona sin internet.",
        },
        {
          question: "¿Cómo paso varias fotos JPG a un solo PDF?",
          answer: "Abre JPG a PDF y suelta tus fotos. Cada foto queda en una página y descargas un solo PDF.",
        },
        {
          question: "¿Cómo bajo el peso de una foto sin que se note?",
          answer:
            "Usa Comprimir imágenes: eliges la calidad o un peso máximo, como 500 KB, y ves cuánto pesa antes de descargar.",
        },
      ],
    },
    png: {
      title: "PNG: quita fondos, convierte y comprime gratis",
      description:
        "Herramientas gratis para PNG: quitar fondo, PNG a JPG, comprimir, SVG a PNG, PDF a PNG y cambiar tamaño. Todo en tu navegador, sin subir nada.",
      h1: "Herramientas para PNG",
      lead: "Quita el fondo y baja un PNG transparente, pasa PNG a JPG o WebP, o reduce su peso. Sin cuentas y sin subir tus imágenes.",
      faqs: [
        {
          question: "¿Cómo consigo un PNG sin fondo?",
          answer:
            "Abre Quitar fondo de imagen y suelta tu foto. Un modelo de IA borra el fondo en tu equipo y descargas un PNG transparente.",
        },
        {
          question: "¿Puedo pasar un PNG a JPG o WebP?",
          answer:
            "Sí, con Convertir imágenes. Si el PNG tiene partes transparentes, al pasarlo a JPG eliges el color del fondo.",
        },
        {
          question: "¿Se suben mis imágenes?",
          answer: "No. Todo pasa en tu navegador y tus imágenes nunca salen de tu equipo.",
        },
      ],
    },
    webp: {
      title: "WebP: convierte a JPG o PNG y al revés",
      description:
        "Convierte WebP a JPG o PNG, y JPG o PNG a WebP. También comprime, recorta y cambia el tamaño de imágenes WebP. Gratis y sin subir archivos.",
      h1: "Herramientas para WebP",
      lead: "Pasa imágenes WebP a JPG o PNG para abrirlas en cualquier programa, o convierte tus fotos a WebP para que tu web cargue más rápido.",
      faqs: [
        {
          question: "¿Cómo paso una imagen WebP a JPG?",
          answer:
            "Abre Convertir imágenes, suelta tus WebP y elige JPG. Puedes convertir una o muchas a la vez y bajarlas en un ZIP.",
        },
        {
          question: "¿Por qué usar WebP en mi página web?",
          answer:
            "Una foto en WebP suele pesar bastante menos que en JPG con una calidad parecida, así que tu página carga más rápido.",
        },
        {
          question: "¿Pierdo calidad al convertir?",
          answer: "Al pasar a JPG o WebP eliges la calidad. PNG no pierde calidad, pero el archivo pesa más.",
        },
      ],
    },
    heic: {
      title: "HEIC: pasa fotos del iPhone a JPG gratis",
      description:
        "Convierte fotos HEIC del iPhone a JPG, PNG o PDF. También comprime, recorta y quita el fondo de fotos HEIC. Gratis, sin cuentas y sin subirlas.",
      h1: "Fotos HEIC del iPhone",
      lead: "Pasa las fotos HEIC del iPhone a JPG o a PDF, comprímelas o recórtalas. Se abren en tu navegador, sin instalar nada ni subirlas.",
      faqs: [
        {
          question: "¿Qué es un archivo HEIC?",
          answer:
            "Es el formato en que el iPhone guarda las fotos. Pesa poco, pero muchos programas y páginas no lo abren; por eso conviene pasarlo a JPG.",
        },
        {
          question: "¿Puedo convertir muchas fotos HEIC a la vez?",
          answer: "Sí. Suelta todas tus fotos en HEIC a JPG y bájalas juntas en un ZIP.",
        },
        {
          question: "¿Se suben mis fotos?",
          answer: "No. Las fotos se convierten en tu navegador y nunca salen de tu equipo.",
        },
      ],
    },
    svg: {
      title: "SVG: convierte a PNG y optimiza gratis",
      description:
        "Convierte SVG a PNG, JPG o WebP, optimiza su código y crea favicons, códigos QR y de barras en SVG. Gratis y en tu navegador, sin subir archivos.",
      h1: "Herramientas para SVG",
      lead: "Pasa un SVG a PNG, JPG o WebP en alta resolución, limpia su código o crea favicons, códigos QR y de barras en SVG.",
      faqs: [
        {
          question: "¿Cómo paso un SVG a PNG?",
          answer: "Abre Convertir y optimizar SVG, pega o suelta tu SVG, elige la escala y descarga el PNG.",
        },
        {
          question: "¿Qué es un SVG?",
          answer:
            "Es una imagen hecha de formas y no de píxeles, así que se ve nítida en cualquier tamaño. Es ideal para logos, íconos y códigos QR.",
        },
        {
          question: "¿Puedo bajar un código QR en SVG?",
          answer: "Sí. El generador de códigos QR y el de códigos de barras descargan en PNG o en SVG.",
        },
      ],
    },
    mp4: {
      title: "MP4: comprime, corta y convierte videos gratis",
      description:
        "Herramientas gratis para MP4: comprimir, cortar, unir y convertir videos, video a MP3, video a GIF y transcribir. Todo en tu navegador.",
      h1: "Herramientas para videos MP4",
      lead: "Comprime un video para mandarlo por WhatsApp, córtalo, sácale el audio en MP3 o pásalo a texto. Sin subirlo a ningún lado.",
      faqs: [
        {
          question: "¿Cómo bajo el peso de un video para WhatsApp?",
          answer:
            "Abre Comprimir video, suelta tu video y descarga una versión más liviana para mandarla por WhatsApp o por correo.",
        },
        {
          question: "¿Puedo pasar un video MOV del iPhone a MP4?",
          answer: "Sí. Convertir video pasa videos MOV, MKV o WebM a MP4 para verlos en cualquier equipo.",
        },
        {
          question: "¿Mi video se sube a internet?",
          answer:
            "No. El video se procesa en tu navegador y nunca sale de tu equipo. Un video largo puede tardar más según la potencia de tu equipo.",
        },
      ],
    },
    mp3: {
      title: "MP3: convierte, corta y une audios gratis",
      description:
        "Herramientas gratis para MP3: video a MP3, audios de WhatsApp a MP3, cortar, unir, quitar ruido y transcribir audio a texto. Sin subir archivos.",
      h1: "Herramientas para audios MP3",
      lead: "Saca el MP3 de un video, pasa notas de voz de WhatsApp a MP3, corta una canción o pasa un audio a texto.",
      faqs: [
        {
          question: "¿Cómo paso un audio de WhatsApp a MP3?",
          answer: "Abre Convertir audio, suelta la nota de voz y elige MP3.",
        },
        {
          question: "¿Puedo sacar el audio de un video?",
          answer: "Sí. Video a MP3 guarda el audio de tu video en MP3, M4A o WAV.",
        },
        {
          question: "¿Cómo paso un audio a texto?",
          answer:
            "Transcribir audio a texto usa un modelo de IA que corre en tu equipo. Puedes copiar el texto o bajar subtítulos SRT y VTT.",
        },
      ],
    },
    json: {
      title: "JSON: formatea, valida y convierte gratis",
      description:
        "Herramientas gratis para JSON: formatear y validar, JSON a CSV, CSV a JSON, JSON a YAML o TOML y decodificar JWT. Tus datos no salen de tu equipo.",
      h1: "Herramientas para JSON",
      lead: "Formatea y valida JSON, pásalo a CSV para Excel o a YAML, o mira qué dice un JWT. Tus datos no salen de tu navegador.",
      faqs: [
        {
          question: "¿Cómo encuentro el error en un JSON?",
          answer: "Pega tu JSON en Formatear JSON: si no es válido, te dice en qué línea está el error.",
        },
        {
          question: "¿Puedo pasar un JSON a Excel?",
          answer: "Sí. Convertir CSV y JSON pasa tu JSON a un CSV listo para abrir en Excel.",
        },
        {
          question: "¿Es seguro pegar datos privados?",
          answer: "Sí. Todo se procesa en tu navegador y nada se envía a un servidor, ni siquiera tokens o claves.",
        },
      ],
    },
    csv: {
      title: "CSV y Excel: abre, filtra y convierte gratis",
      description:
        "Abre archivos CSV y Excel en tu navegador: filtra, ordena, quita duplicados y exporta a Excel, CSV o JSON. Gratis y sin subir tus datos.",
      h1: "CSV y Excel",
      lead: "Abre un CSV o un Excel, fíltralo, ordénalo y quita filas repetidas, o pásalo a JSON. Sin instalar Excel y sin subir tus datos.",
      faqs: [
        {
          question: "¿Puedo abrir un CSV sin Excel?",
          answer: "Sí. El visor de CSV y Excel lo abre en tu navegador para filtrarlo, ordenarlo y quitar filas repetidas.",
        },
        {
          question: "¿Cómo paso un CSV a JSON?",
          answer: "Abre Convertir CSV y JSON, pega tu CSV o elige el archivo, y copia o descarga el JSON.",
        },
        {
          question: "¿Funciona con archivos de Excel?",
          answer: "Sí. Abre archivos XLSX, incluso con varias hojas, y los exporta a CSV, Excel o JSON.",
        },
      ],
    },
    qr: {
      title: "Códigos QR: crea y lee QR gratis",
      description:
        "Crea códigos QR gratis para enlaces, wifi y WhatsApp en PNG o SVG, lee QR con la cámara o desde una imagen y genera códigos de barras.",
      h1: "Códigos QR",
      lead: "Crea códigos QR para enlaces, wifi o WhatsApp, léelos con la cámara o desde una foto, y haz códigos de barras.",
      faqs: [
        {
          question: "¿Los códigos QR de frikit vencen?",
          answer:
            "No. El QR guarda tu enlace o texto dentro del código, sin pasar por ningún servidor, así que funciona para siempre.",
        },
        {
          question: "¿Cómo hago un QR para mi wifi?",
          answer:
            "En el generador de códigos QR elige Wifi, escribe el nombre y la clave de la red y descarga el QR. Al escanearlo, el teléfono se conecta.",
        },
        {
          question: "¿Puedo leer un QR desde una foto?",
          answer: "Sí. El lector de códigos QR lee QR y códigos de barras con la cámara o desde una imagen.",
        },
      ],
    },
    word: {
      title: "Word y DOCX: pasa PDF a Word y Word a PDF gratis",
      description:
        "Convierte PDF a Word editable (.docx) y documentos Word a PDF en tu navegador. También extrae texto con OCR y edita PDF sin subir tus archivos.",
      h1: "Documentos Word y DOCX",
      lead: "Pasa un PDF a Word editable (.docx) o convierte tu documento Word a PDF al instante. Todo ocurre en tu equipo, sin registro ni servidores.",
      faqs: [
        {
          question: "¿Cómo paso un PDF a Word editable?",
          answer: "Abre PDF a Word y Word a PDF, suelta tu archivo PDF y descarga el documento .docx listo para editar en Word o Google Docs.",
        },
        {
          question: "¿Qué pasa si mi PDF es un escaneo o foto?",
          answer: "Usa primero OCR de PDF escaneado para reconocer el texto en tu equipo y generar un PDF buscable o copiar el texto.",
        },
        {
          question: "¿Mis documentos Word se suben a internet?",
          answer: "No. Tanto la lectura de archivos .docx como la conversión a PDF corren por completo dentro de tu navegador.",
        },
      ],
    },
  },
  topics: {
    video: {
      title: "Editar video gratis: comprime, corta y convierte",
      description:
        "Herramientas gratis para video: comprimir, cortar, unir, convertir a MP4, pasar a GIF o MP3 y grabar la pantalla. En tu navegador, sin subir nada.",
      h1: "Herramientas para video",
      lead: "Comprime un video para WhatsApp, córtalo, únelo con otros o sácale el audio. Todo pasa en tu navegador, así que tus videos no se suben a ningún lado.",
      faqs: [
        {
          question: "¿Puedo editar videos sin instalar nada?",
          answer:
            "Sí. Abre la herramienta que necesitas, suelta tu video y descarga el resultado. Funciona en el navegador de tu computadora o de tu celular.",
        },
        {
          question: "¿Cómo junto varios videos en uno?",
          answer: "Abre Unir videos, suelta tus archivos, ordénalos como quieras y descarga un solo video.",
        },
        {
          question: "¿Puedo grabar la pantalla con mi voz?",
          answer: "Sí. Grabar pantalla graba toda la pantalla, una ventana o una pestaña, con o sin el sonido del micrófono.",
        },
      ],
    },
    audio: {
      title: "Editar audio gratis: convierte, corta y une audios",
      description:
        "Herramientas gratis para audio: convertir a MP3, cortar y unir audios, quitar ruido, grabar tu voz y pasar audio a texto. Todo en tu navegador.",
      h1: "Herramientas para audio",
      lead: "Pasa notas de voz a MP3, corta una canción, junta varios audios o límpiales el ruido. Tus audios no salen de tu equipo.",
      faqs: [
        {
          question: "¿Cómo le quito el ruido de fondo a un audio?",
          answer:
            "Abre Quitar ruido de audio y suelta tu archivo. Un modelo de IA limpia el ruido en tu equipo y descargas el audio limpio.",
        },
        {
          question: "¿Puedo grabar mi voz y bajarla en MP3?",
          answer: "Sí. La grabadora de voz usa el micrófono de tu equipo y guarda la grabación en MP3 o M4A.",
        },
        {
          question: "¿Se suben mis audios?",
          answer: "No. Todo se procesa en tu navegador y tus audios nunca salen de tu equipo.",
        },
      ],
    },
    excel: {
      title: "Excel online gratis: abre archivos y extrae tablas",
      description:
        "Abre archivos Excel y CSV sin instalar nada, pasa las tablas de un PDF a Excel y convierte facturas XML en Excel. Gratis y sin subir tus archivos.",
      h1: "Herramientas para Excel",
      lead: "Abre y filtra un Excel en tu navegador, saca las tablas de un PDF a Excel o pasa tus facturas XML a una hoja de cálculo.",
      faqs: [
        {
          question: "¿Puedo abrir un archivo de Excel sin tener Excel?",
          answer:
            "Sí. El visor de CSV y Excel abre archivos XLSX en tu navegador, incluso con varias hojas, para filtrarlos, ordenarlos y exportarlos.",
        },
        {
          question: "¿Cómo paso un estado de cuenta en PDF a Excel?",
          answer: "Abre PDF a Excel y CSV y suelta tu PDF. Encuentra las tablas de cada página y descargas un archivo .xlsx o CSV.",
        },
        {
          question: "¿Se suben mis archivos?",
          answer: "No. Las hojas se abren y se convierten en tu navegador, así que tus datos no salen de tu equipo.",
        },
      ],
    },
    factura: {
      title: "Facturas: abre XML, crea recibos y calcula el IVA",
      description:
        "Abre facturas electrónicas XML de SUNAT, SAT (CFDI) y DIAN y pásalas a PDF, crea cotizaciones y recibos en PDF y escribe montos en letras. Gratis.",
      h1: "Herramientas para facturas",
      lead: "Abre la factura electrónica en XML y pásala a PDF o Excel, crea una cotización o un recibo en PDF y escribe el monto en letras.",
      faqs: [
        {
          question: "¿Cómo paso una factura XML a PDF?",
          answer:
            "Abre Ver factura electrónica XML y suelta el archivo. Funciona con facturas de SUNAT, SAT (CFDI) y DIAN, y descargas el PDF o un Excel.",
        },
        {
          question: "¿Puedo crear una factura en PDF?",
          answer:
            "Sí. Crear cotización o recibo PDF arma cotizaciones, recibos y facturas con tu logo e impuestos. No reemplaza la factura electrónica de tu país.",
        },
        {
          question: "¿Cómo escribo el monto de una factura en letras?",
          answer: "Usa Números a letras: escribe el monto, elige la moneda y copia el texto listo para la factura o el cheque.",
        },
      ],
    },
    password: {
      title: "Contraseñas: genera claves seguras y protege PDF",
      description:
        "Crea contraseñas seguras y aleatorias, ponle contraseña a un PDF o quítasela a uno tuyo. Gratis y en tu navegador: nada se envía a internet.",
      h1: "Herramientas para contraseñas",
      lead: "Genera una contraseña fuerte del largo que quieras, protege un PDF con clave o quítale la contraseña a uno tuyo.",
      faqs: [
        {
          question: "¿Las contraseñas que genero se guardan en algún lado?",
          answer:
            "No. Se crean en tu navegador con un generador aleatorio seguro y no se envían ni se guardan en ningún servidor.",
        },
        {
          question: "¿Cómo le pongo contraseña a un PDF?",
          answer: "Abre Proteger PDF, suelta tu archivo y escribe la contraseña dos veces. El PDF que descargas pide esa contraseña para abrirse.",
        },
        {
          question: "¿Puedo quitarle la contraseña a un PDF?",
          answer:
            "Sí, si la conoces. Desbloquear PDF quita la contraseña o las restricciones para copiar e imprimir, y la clave no sale de tu navegador.",
        },
      ],
    },
    whatsapp: {
      title: "WhatsApp: crea enlaces y pasa audios a MP3 gratis",
      description:
        "Crea un enlace directo y un QR de WhatsApp, pasa notas de voz a MP3 o a texto y comprime videos para enviarlos. Gratis y sin subir tus archivos.",
      h1: "Herramientas para WhatsApp",
      lead: "Arma un enlace wa.me con mensaje, pasa una nota de voz a MP3 o a texto y bájale el peso a un video antes de mandarlo.",
      faqs: [
        {
          question: "¿Cómo creo un enlace directo a mi WhatsApp?",
          answer:
            "Abre Enlace y QR de WhatsApp, elige tu país y escribe tu número. Si quieres, agrega un mensaje. Copias el enlace wa.me o bajas el código QR.",
        },
        {
          question: "¿Puedo pasar una nota de voz a texto?",
          answer: "Sí. Transcribir audio a texto pasa notas de voz a texto con un modelo de IA que corre en tu equipo.",
        },
        {
          question: "¿Cómo mando un video pesado por WhatsApp?",
          answer: "Abre Comprimir video, suelta tu video y descarga una versión más liviana, que se envía más rápido.",
        },
      ],
    },
  },
  categories: {
    pdf: { title: "PDF: une, comprime y edita PDF gratis", h1: "Herramientas para PDF" },
    images: { title: "Imágenes: comprime, recorta y quita fondos gratis", h1: "Herramientas para imágenes" },
    media: { title: "Video y audio: comprime, corta y convierte gratis", h1: "Herramientas para video y audio" },
    text: { title: "Texto: cuenta palabras, compara y limpia gratis", h1: "Herramientas para texto" },
    data: { title: "Datos y archivos: CSV, Excel, JSON y ZIP gratis", h1: "Herramientas para datos y archivos" },
    calculators: { title: "Calculadoras de porcentaje, IVA y préstamos", h1: "Calculadoras en línea" },
    documents: { title: "Documentos: valida RUC, RFC, CURP y crea recibos", h1: "Documentos y validadores" },
    generators: { title: "Generadores de QR, códigos de barras y claves", h1: "Generadores en línea" },
    dev: { title: "Herramientas para programar: JSON, JWT, Base64", h1: "Herramientas para programar" },
  },
};
