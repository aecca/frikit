import type { Localized } from "./paths";
import type { ToolId } from "./types";

export type Aliases = Partial<Localized<readonly string[]>>;

export const toolAliases: Partial<Record<ToolId, Aliases>> = {
  "pdf-merge": {
    es: ["unir-pdfs", "juntar-pdf", "juntar-pdfs", "combinar-pdf", "unir-archivos-pdf", "unir-pdf-online"],
    pt: ["juntar-pdfs", "mesclar-pdf", "combinar-pdf", "juntar-arquivos-pdf", "juntar-pdf-online"],
    en: ["combine-pdf", "merge-pdfs", "join-pdf", "pdf-merger", "merge-pdf-online"],
  },
  "pdf-compress": {
    es: ["reducir-pdf", "reducir-tamano-pdf", "bajar-peso-pdf", "achicar-pdf", "comprimir-pdf-online"],
    pt: ["compactar-pdf", "reduzir-pdf", "reduzir-tamanho-pdf", "diminuir-tamanho-pdf", "comprimir-pdf-online"],
    en: ["reduce-pdf-size", "pdf-compressor", "shrink-pdf", "compress-pdf-online"],
  },
  "pdf-split": {
    es: ["separar-pdf", "extraer-paginas-pdf", "cortar-pdf"],
    pt: ["separar-pdf", "extrair-paginas-pdf"],
    en: ["pdf-splitter", "extract-pdf-pages", "separate-pdf"],
  },
  "images-to-pdf": {
    es: ["crear-pdf", "imagen-a-pdf", "imagenes-a-pdf", "foto-a-pdf", "fotos-a-pdf", "png-a-pdf"],
    pt: ["criar-pdf", "imagem-para-pdf", "foto-para-pdf", "png-para-pdf"],
    en: ["create-pdf", "image-to-pdf", "images-to-pdf", "photo-to-pdf", "png-to-pdf"],
  },
  "pdf-to-images": {
    es: ["pdf-a-imagen", "pdf-a-png", "pdf-a-foto"],
    pt: ["pdf-para-imagem", "pdf-para-png"],
    en: ["pdf-to-image", "pdf-to-png", "pdf-to-images"],
  },
  "pdf-word": {
    es: ["word-a-pdf", "pdf-a-docx", "docx-a-pdf", "convertir-pdf-a-word"],
    pt: ["word-para-pdf", "pdf-para-docx", "docx-para-pdf"],
    en: ["word-to-pdf", "pdf-to-docx", "docx-to-pdf"],
  },
  "pdf-to-excel": {
    es: ["pdf-a-csv", "pdf-a-xlsx"],
    pt: ["pdf-para-csv", "pdf-para-xlsx"],
    en: ["pdf-to-csv", "pdf-to-xlsx"],
  },
  "pdf-editor": {
    es: ["editar-pdf", "editor-de-pdf"],
    pt: ["editar-pdf", "editor-de-pdf"],
    en: ["edit-pdf"],
  },
  "pdf-ocr": {
    es: ["pdf-escaneado-a-texto"],
    pt: ["pdf-escaneado-para-texto"],
    en: ["scanned-pdf-to-text"],
  },
  "pdf-organize": {
    es: ["eliminar-paginas-pdf", "borrar-paginas-pdf", "ordenar-paginas-pdf"],
    pt: ["excluir-paginas-pdf", "remover-paginas-pdf"],
    en: ["delete-pdf-pages", "remove-pdf-pages", "reorder-pdf-pages"],
  },
  "pdf-rotate": {
    es: ["girar-pdf"],
    pt: ["rotacionar-pdf"],
  },
  "pdf-sign": {
    es: ["firmar-documento", "firma-pdf", "firmar-pdf-online"],
    pt: ["assinatura-pdf", "assinar-documento"],
    en: ["pdf-signature", "esign-pdf", "add-signature-to-pdf"],
  },
  "pdf-protect": {
    es: ["poner-contrasena-pdf", "encriptar-pdf", "bloquear-pdf"],
    pt: ["colocar-senha-pdf", "criptografar-pdf", "bloquear-pdf"],
    en: ["password-protect-pdf", "encrypt-pdf", "lock-pdf"],
  },
  "pdf-unlock": {
    es: ["quitar-contrasena-pdf", "desproteger-pdf"],
    pt: ["remover-senha-pdf", "tirar-senha-pdf"],
    en: ["remove-pdf-password", "pdf-password-remover", "decrypt-pdf"],
  },
  "pdf-to-text": {
    es: ["pdf-a-txt", "extraer-texto-pdf"],
    pt: ["pdf-para-txt", "extrair-texto-pdf"],
    en: ["pdf-to-txt", "extract-text-from-pdf"],
  },
  "pdf-page-numbers": {
    es: ["enumerar-paginas-pdf", "paginar-pdf"],
    pt: ["paginar-pdf"],
    en: ["number-pdf-pages", "pdf-page-numbers"],
  },
  "image-compress": {
    es: ["comprimir-imagenes", "comprimir-foto", "comprimir-fotos", "comprimir-jpg", "comprimir-png", "reducir-peso-imagen"],
    pt: ["comprimir-imagens", "comprimir-foto", "comprimir-jpg", "comprimir-png"],
    en: ["compress-images", "image-compressor", "compress-jpg", "compress-png", "compress-photo", "reduce-image-size"],
  },
  "remove-background": {
    es: ["quitar-fondo-imagen", "quitar-fondo-foto", "eliminar-fondo", "borrar-fondo", "fondo-transparente"],
    pt: ["tirar-fundo", "remover-fundo-imagem", "apagar-fundo", "fundo-transparente"],
    en: ["background-remover", "remove-image-background", "transparent-background"],
  },
  "image-resize": {
    es: ["cambiar-tamano-imagen", "cambiar-tamano-foto", "redimensionar-foto"],
    pt: ["redimensionar-foto", "mudar-tamanho-imagem"],
    en: ["image-resizer", "resize-photo", "resize-images"],
  },
  "image-convert": {
    es: ["convertir-imagenes", "webp-a-jpg", "png-a-jpg", "jpg-a-png", "webp-a-png", "convertir-a-webp"],
    pt: ["converter-imagens", "webp-para-jpg", "png-para-jpg", "jpg-para-png", "webp-para-png"],
    en: ["image-converter", "webp-to-jpg", "png-to-jpg", "jpg-to-png", "webp-to-png", "jpg-to-webp"],
  },
  "heic-to-jpg": {
    es: ["convertir-heic", "heic-a-jpeg"],
    pt: ["converter-heic", "heic-para-jpeg"],
    en: ["heic-to-jpeg", "heic-converter", "convert-heic"],
  },
  "image-crop": {
    es: ["recortar-foto", "cortar-imagen", "cortar-foto"],
    pt: ["recortar-foto", "cortar-imagem", "cortar-foto"],
    en: ["crop-photo", "image-cropper"],
  },
  "photo-blur": {
    es: ["pixelar-imagen", "desenfocar-foto", "difuminar-imagen"],
    pt: ["desfocar-foto", "pixelar-imagem"],
    en: ["blur-image", "pixelate-image", "blur-face"],
  },
  "image-merge": {
    es: ["unir-fotos", "juntar-fotos", "juntar-imagenes"],
    pt: ["juntar-fotos", "unir-fotos", "unir-imagens"],
    en: ["combine-images", "merge-photos", "combine-photos"],
  },
  "image-palette": {
    es: ["paleta-de-colores", "extraer-colores-imagen"],
    pt: ["paleta-de-cores", "extrair-cores-imagem"],
    en: ["color-palette-from-image", "extract-colors-from-image"],
  },
  "svg-converter": {
    es: ["svg-a-png", "svg-a-jpg", "optimizar-svg"],
    pt: ["svg-para-png", "svg-para-jpg", "otimizar-svg"],
    en: ["svg-to-png", "svg-to-jpg", "optimize-svg"],
  },
  "id-photo": {
    es: ["foto-carne", "foto-pasaporte", "foto-tamano-pasaporte", "foto-tamano-carnet", "foto-para-visa"],
    pt: ["foto-passaporte", "foto-para-documento", "foto-para-visto"],
    en: ["id-photo", "passport-photo-maker", "visa-photo"],
  },
  "image-upscale": {
    es: ["mejorar-calidad-imagen", "aumentar-resolucion-imagen"],
    pt: ["melhorar-qualidade-imagem", "aumentar-resolucao-imagem"],
    en: ["image-upscaler", "increase-image-resolution"],
  },
  "image-watermark": {
    es: ["marca-de-agua-foto", "poner-marca-de-agua"],
    pt: ["marca-dagua-foto", "colocar-marca-dagua"],
    en: ["add-watermark", "watermark-photo"],
  },
  "image-rotate": {
    es: ["girar-imagen", "girar-foto", "rotar-foto"],
    pt: ["rotacionar-imagem", "girar-foto"],
    en: ["rotate-photo", "flip-image"],
  },
  "image-metadata": {
    es: ["quitar-metadatos", "borrar-exif", "eliminar-metadatos"],
    pt: ["remover-metadados", "remover-exif"],
    en: ["remove-exif", "exif-remover", "remove-metadata"],
  },
  "video-compress": {
    es: ["comprimir-videos", "comprimir-mp4", "reducir-tamano-video", "comprimir-video-online"],
    pt: ["compactar-video", "comprimir-mp4", "reduzir-tamanho-video"],
    en: ["video-compressor", "compress-mp4", "reduce-video-size"],
  },
  "video-to-mp3": {
    es: ["mp4-a-mp3", "extraer-audio-de-video", "convertir-video-a-mp3"],
    pt: ["mp4-para-mp3", "extrair-audio-de-video"],
    en: ["mp4-to-mp3", "extract-audio-from-video", "video-to-audio"],
  },
  "audio-transcribe": {
    es: ["audio-a-texto", "voz-a-texto", "video-a-texto", "transcribir-video"],
    pt: ["audio-para-texto", "voz-para-texto", "video-para-texto", "transcrever-video"],
    en: ["audio-to-text", "speech-to-text", "video-to-text", "transcribe-video"],
  },
  "audio-convert": {
    es: ["convertir-a-mp3", "audio-a-mp3", "opus-a-mp3", "m4a-a-mp3", "wav-a-mp3", "ogg-a-mp3"],
    pt: ["converter-para-mp3", "audio-para-mp3", "opus-para-mp3", "m4a-para-mp3", "wav-para-mp3", "ogg-para-mp3"],
    en: ["convert-audio", "convert-to-mp3", "m4a-to-mp3", "wav-to-mp3", "opus-to-mp3", "ogg-to-mp3"],
  },
  "video-convert": {
    es: ["mov-a-mp4", "webm-a-mp4", "mkv-a-mp4", "convertir-a-mp4"],
    pt: ["mov-para-mp4", "webm-para-mp4", "mkv-para-mp4", "converter-para-mp4"],
    en: ["convert-video", "mov-to-mp4", "webm-to-mp4", "mkv-to-mp4"],
  },
  "video-trim": {
    es: ["recortar-video"],
    pt: ["recortar-video"],
    en: ["cut-video", "video-cutter", "video-trimmer"],
  },
  "video-to-gif": {
    es: ["mp4-a-gif", "crear-gif", "hacer-gif"],
    pt: ["mp4-para-gif", "criar-gif", "fazer-gif"],
    en: ["mp4-to-gif", "gif-maker", "make-gif"],
  },
  "audio-trim": {
    es: ["recortar-audio", "cortar-mp3", "cortar-cancion"],
    pt: ["cortar-mp3", "cortar-musica"],
    en: ["cut-audio", "cut-mp3", "trim-mp3", "mp3-cutter", "ringtone-maker"],
  },
  "voice-recorder": {
    es: ["grabar-voz", "grabar-audio", "grabadora"],
    pt: ["gravar-voz", "gravar-audio"],
    en: ["record-audio", "audio-recorder", "record-voice"],
  },
  "screen-recorder": {
    es: ["grabador-de-pantalla", "grabar-pantalla-pc"],
    pt: ["gravador-de-tela", "gravar-tela-pc"],
    en: ["record-screen", "screen-recording"],
  },
  "video-merge": {
    es: ["juntar-videos", "combinar-videos"],
    pt: ["combinar-videos"],
    en: ["combine-videos", "join-videos", "video-merger"],
  },
  "audio-merge": {
    es: ["juntar-audios", "unir-mp3"],
    pt: ["juntar-mp3"],
    en: ["combine-audio", "merge-mp3", "join-mp3"],
  },
  "video-mute": {
    es: ["silenciar-video", "quitar-sonido-video", "video-sin-sonido"],
    pt: ["silenciar-video", "tirar-som-video", "tirar-audio-video"],
    en: ["mute-video", "remove-sound-from-video"],
  },
  "audio-denoise": {
    es: ["eliminar-ruido", "eliminar-ruido-de-fondo", "reducir-ruido", "limpiar-audio"],
    pt: ["remover-ruido", "reduzir-ruido", "limpar-audio"],
    en: ["noise-reduction", "remove-background-noise", "denoise-audio"],
  },
  "word-counter": {
    es: ["contador-de-palabras", "contar-caracteres", "contador-de-caracteres", "contador-de-letras"],
    pt: ["contador-de-palavras", "contar-caracteres", "contador-de-caracteres"],
    en: ["character-counter", "count-words", "count-characters", "word-count"],
  },
  "image-to-text": {
    es: ["foto-a-texto", "extraer-texto-de-imagen"],
    pt: ["foto-para-texto", "extrair-texto-de-imagem"],
    en: ["photo-to-text", "extract-text-from-image"],
  },
  "case-converter": {
    es: ["mayusculas-a-minusculas", "convertir-a-mayusculas", "convertir-a-minusculas"],
    pt: ["maiusculas-para-minusculas", "converter-para-maiusculas", "converter-para-minusculas"],
    en: ["uppercase-to-lowercase", "lowercase-to-uppercase", "convert-case", "title-case"],
  },
  "text-cleaner": {
    es: ["quitar-saltos-de-linea", "quitar-espacios-dobles"],
    pt: ["remover-quebras-de-linha"],
    en: ["clean-text", "remove-line-breaks"],
  },
  "sort-lines": {
    es: ["ordenar-lista", "orden-alfabetico"],
    pt: ["ordenar-lista", "colocar-em-ordem-alfabetica"],
    en: ["sort-lines", "alphabetize-list", "alphabetical-order", "sort-list"],
  },
  "text-diff": {
    es: ["comparar-texto", "diferencias-entre-textos"],
    pt: ["comparar-texto"],
    en: ["text-compare", "diff-checker", "text-diff", "compare-texts"],
  },
  "markdown-latex": {
    es: ["editor-markdown", "editor-latex", "markdown-a-pdf"],
    pt: ["editor-markdown", "editor-latex", "markdown-para-pdf"],
    en: ["markdown-editor", "latex-editor", "markdown-to-pdf"],
  },
  "table-viewer": {
    es: ["abrir-csv", "abrir-excel", "visor-excel", "visor-csv"],
    pt: ["abrir-csv", "abrir-excel", "visualizador-excel", "visualizador-csv"],
    en: ["csv-viewer", "excel-viewer", "xlsx-viewer", "open-csv", "open-excel"],
  },
  "zip-files": {
    es: ["descomprimir-zip", "abrir-zip", "crear-zip", "extraer-zip"],
    pt: ["descompactar-zip", "abrir-zip", "criar-zip", "extrair-zip"],
    en: ["unzip", "unzip-files", "open-zip", "extract-zip", "create-zip"],
  },
  "data-converter": {
    es: ["json-a-yaml", "yaml-a-json", "toml-a-json", "json-a-toml"],
    pt: ["json-para-yaml", "yaml-para-json", "toml-para-json", "json-para-toml"],
    en: ["json-to-yaml", "yaml-to-json", "toml-to-json", "json-to-toml"],
  },
  "sql-formatter": {
    es: ["formateador-sql"],
    pt: ["formatador-sql"],
    en: ["format-sql", "sql-beautifier"],
  },
  "csv-json": {
    es: ["json-a-csv", "json-a-excel", "excel-a-json"],
    pt: ["json-para-csv", "json-para-excel", "excel-para-json"],
    en: ["json-to-csv", "json-to-excel", "excel-to-json"],
  },
  percentage: {
    es: ["calculadora-de-porcentajes", "calculadora-porcentaje", "sacar-porcentaje", "porcentaje"],
    pt: ["calculadora-de-porcentagem", "porcentagem"],
    en: ["calculate-percentage", "percent-calculator", "percentage"],
  },
  "vat-calculator": {
    es: ["calculadora-de-iva", "calculadora-iva", "calcular-igv", "sacar-iva", "quitar-iva"],
    pt: ["calculadora-de-iva"],
    en: ["calculate-vat"],
  },
  "loan-calculator": {
    es: ["calculadora-de-prestamos", "simulador-de-credito", "calcular-cuota", "tabla-de-amortizacion"],
    pt: ["calculadora-de-emprestimo", "simulador-de-financiamento"],
    en: ["loan-payment-calculator", "amortization-calculator", "amortization-schedule"],
  },
  "rule-of-three": {
    es: ["regla-de-tres-simple", "regla-de-3", "calculadora-regla-de-tres"],
    pt: ["regra-de-3", "calculadora-regra-de-tres"],
    en: ["rule-of-three-calculator", "proportion-calculator"],
  },
  "business-days": {
    es: ["dias-habiles", "calculadora-de-dias-habiles", "contar-dias-habiles"],
    pt: ["dias-uteis", "calculadora-de-dias-uteis"],
    en: ["business-days", "working-days-calculator"],
  },
  "unit-converter": {
    es: ["convertir-unidades", "convertidor-de-unidades"],
    pt: ["converter-unidades"],
    en: ["convert-units"],
  },
  "roman-numerals": {
    es: ["convertir-numeros-romanos", "conversor-de-numeros-romanos"],
    pt: ["conversor-de-numeros-romanos"],
    en: ["roman-numeral-converter"],
  },
  "invoice-generator": {
    es: ["crear-factura", "generador-de-facturas", "hacer-factura", "crear-recibo", "generador-de-cotizaciones", "crear-presupuesto"],
    pt: ["criar-recibo", "gerador-de-orcamento", "fazer-orcamento", "gerador-de-recibo"],
    en: ["invoice-maker", "create-invoice", "quote-generator", "receipt-maker"],
  },
  "invoice-xml": {
    es: ["visor-cfdi", "xml-a-pdf", "cfdi-a-pdf", "factura-xml-a-pdf", "xml-a-excel"],
    pt: ["xml-para-pdf", "xml-para-excel"],
    en: ["xml-to-pdf", "cfdi-viewer", "xml-to-excel"],
  },
  "number-to-words": {
    es: ["numero-a-letras", "convertir-numeros-a-letras", "monto-en-letras", "cantidad-con-letra"],
    pt: ["numeros-por-extenso", "valor-por-extenso"],
    en: ["numbers-to-words", "amount-in-words"],
  },
  ruc: {
    es: ["consulta-ruc", "verificar-ruc"],
  },
  rfc: {
    es: ["consulta-rfc", "verificar-rfc"],
  },
  curp: {
    es: ["consulta-curp", "verificar-curp"],
  },
  clabe: {
    es: ["verificar-clabe", "clabe-interbancaria"],
  },
  cuit: {
    es: ["validar-cuil", "consulta-cuit", "verificar-cuit"],
  },
  cbu: {
    es: ["validar-cvu"],
  },
  nit: {
    es: ["calcular-digito-de-verificacion", "consulta-nit"],
  },
  rut: {
    es: ["validar-run", "verificar-rut"],
  },
  "cedula-ec": {
    es: ["validar-ruc-ecuador"],
  },
  cpf: {
    pt: ["verificar-cpf", "consultar-cpf"],
    en: ["cpf-validator"],
  },
  cnpj: {
    pt: ["verificar-cnpj", "consultar-cnpj"],
    en: ["cnpj-validator"],
  },
  "qr-code": {
    es: ["generador-de-qr", "generador-codigo-qr", "crear-qr", "crear-codigo-qr", "codigo-qr"],
    pt: ["gerador-de-qr-code", "gerar-qr-code", "criar-qr-code", "qr-code-gratis"],
    en: ["qr-generator", "create-qr-code", "qr-code-maker", "make-qr-code"],
  },
  "qr-scanner": {
    es: ["lector-de-qr", "leer-qr", "escanear-qr", "lector-codigo-qr"],
    pt: ["leitor-de-qr-code", "ler-qr-code", "escanear-qr-code", "leitor-qr"],
    en: ["qr-scanner", "scan-qr-code", "qr-code-reader", "qr-reader", "barcode-scanner"],
  },
  "whatsapp-link": {
    es: ["link-whatsapp", "link-de-whatsapp", "enlace-de-whatsapp", "generador-link-whatsapp"],
    pt: ["link-do-whatsapp", "gerar-link-whatsapp", "gerador-de-link-whatsapp"],
    en: ["whatsapp-link-generator", "wa-me-link"],
  },
  "barcode-generator": {
    es: ["generador-de-codigo-de-barras", "codigo-de-barras", "crear-codigo-de-barras"],
    pt: ["gerador-de-codigo-de-barras", "codigo-de-barras", "gerar-codigo-de-barras"],
    en: ["barcode-maker", "create-barcode"],
  },
  "password-generator": {
    es: ["generador-contrasenas", "generar-contrasena", "crear-contrasena", "contrasena-segura", "generador-de-claves"],
    pt: ["gerador-de-senha", "gerar-senha", "criar-senha", "senha-forte"],
    en: ["generate-password", "random-password-generator", "strong-password-generator"],
  },
  "json-formatter": {
    es: ["formateador-json", "validar-json", "visor-json"],
    pt: ["formatador-json", "validar-json", "visualizador-json"],
    en: ["format-json", "json-validator", "json-beautifier", "json-viewer", "validate-json"],
  },
  base64: {
    es: ["decodificar-base64", "imagen-a-base64", "base64-a-imagen", "base64-a-texto"],
    pt: ["decodificar-base64", "imagem-para-base64", "base64-para-imagem"],
    en: ["base64-decode", "base64-encode", "base64-decoder", "image-to-base64", "base64-to-image"],
  },
  "jwt-decoder": {
    es: ["decodificador-jwt", "leer-jwt"],
    pt: ["decodificador-jwt"],
    en: ["decode-jwt"],
  },
  "url-encoder": {
    es: ["decodificar-url", "urlencode", "urldecode"],
    pt: ["decodificar-url"],
    en: ["url-encoder", "url-decoder", "url-encode", "url-decode"],
  },
  "regex-tester": {
    es: ["probador-regex", "probar-expresiones-regulares", "expresiones-regulares"],
    pt: ["testador-regex", "expressoes-regulares"],
    en: ["regex-test", "test-regex", "regular-expression-tester", "regex-checker"],
  },
  "hash-generator": {
    es: ["generador-hash", "generador-md5", "generador-sha256", "calcular-hash"],
    pt: ["gerador-hash", "gerador-md5", "gerador-sha256"],
    en: ["md5-generator", "sha256-generator", "checksum-calculator", "hash-calculator"],
  },
  "uuid-generator": {
    es: ["generador-uuid", "generar-uuid", "generador-guid"],
    pt: ["gerador-uuid", "gerar-uuid", "gerador-guid"],
    en: ["generate-uuid", "guid-generator", "uuid-v4-generator", "random-uuid"],
  },
  "timestamp-converter": {
    es: ["conversor-timestamp", "timestamp-a-fecha"],
    pt: ["conversor-timestamp", "timestamp-para-data"],
    en: ["unix-timestamp-converter", "epoch-converter", "timestamp-to-date"],
  },
  "color-converter": {
    es: ["convertir-colores", "hex-a-rgb", "rgb-a-hex"],
    pt: ["converter-cores", "hex-para-rgb", "rgb-para-hex"],
    en: ["hex-to-rgb", "rgb-to-hex", "contrast-checker"],
  },
  "favicon-generator": {
    es: ["generador-de-favicon", "crear-favicon", "png-a-ico"],
    pt: ["gerador-de-favicon", "criar-favicon", "png-para-ico"],
    en: ["favicon-maker", "create-favicon", "png-to-ico"],
  },
};
