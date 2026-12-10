import type { HubCopy } from "./types";

export const pt: HubCopy<"pt"> = {
  home: {
    title: "frikit: ferramentas online grátis, sem enviar arquivos",
    description:
      "Ferramentas grátis que funcionam no navegador: PDF, imagens, vídeo, áudio, texto, calculadoras e documentos da América Latina. Sem enviar seus arquivos.",
  },
  formats: {
    jpg: {
      title: "JPG: converta, comprima e edite fotos grátis",
      description:
        "Ferramentas grátis para JPG: JPG para PDF, PDF para JPG, comprimir, recortar, redimensionar e remover fundo. Sem cadastro e sem enviar suas fotos.",
      h1: "Ferramentas para fotos JPG",
      lead: "Transforme fotos JPG em PDF, reduza o peso, recorte ou remova o fundo. Tudo acontece no seu navegador, então suas fotos não são enviadas para lugar nenhum.",
      faqs: [
        {
          question: "Minhas fotos são enviadas para algum servidor?",
          answer:
            "Não. O frikit trabalha com suas fotos dentro do seu navegador, então elas nunca saem do seu dispositivo. Depois de abrir a página, também funciona sem internet.",
        },
        {
          question: "Como passo várias fotos JPG para um só PDF?",
          answer: "Abra JPG para PDF e arraste suas fotos. Cada foto fica em uma página e você baixa um único PDF.",
        },
        {
          question: "Como reduzo o peso de uma foto sem que dê para notar?",
          answer:
            "Use Comprimir imagens: você escolhe a qualidade ou um tamanho máximo, como 500 KB, e vê quanto o arquivo pesa antes de baixar.",
        },
      ],
    },
    png: {
      title: "PNG: remova o fundo, converta e comprima grátis",
      description:
        "Ferramentas grátis para PNG: remover fundo, PNG para JPG, comprimir, SVG para PNG, PDF para PNG e redimensionar. Tudo no seu navegador, sem enviar nada.",
      h1: "Ferramentas para PNG",
      lead: "Remova o fundo e baixe um PNG transparente, converta PNG para JPG ou WebP, ou reduza o peso. Sem cadastro e sem enviar suas imagens.",
      faqs: [
        {
          question: "Como consigo um PNG sem fundo?",
          answer:
            "Abra Remover fundo de imagem e arraste sua foto. Um modelo de IA apaga o fundo no seu dispositivo e você baixa um PNG transparente.",
        },
        {
          question: "Posso converter um PNG para JPG ou WebP?",
          answer:
            "Sim, com Converter imagens. Se o PNG tiver partes transparentes, ao passar para JPG você escolhe a cor do fundo.",
        },
        {
          question: "Minhas imagens são enviadas?",
          answer: "Não. Tudo acontece no seu navegador e suas imagens nunca saem do seu dispositivo.",
        },
      ],
    },
    webp: {
      title: "WebP: converta para JPG ou PNG e vice-versa",
      description:
        "Converta WebP para JPG ou PNG, e JPG ou PNG para WebP. Também dá para comprimir, recortar e redimensionar imagens WebP. Grátis e sem enviar arquivos.",
      h1: "Ferramentas para WebP",
      lead: "Passe imagens WebP para JPG ou PNG e abra em qualquer programa, ou converta suas fotos em WebP para seu site carregar mais rápido.",
      faqs: [
        {
          question: "Como converto uma imagem WebP para JPG?",
          answer:
            "Abra Converter imagens, arraste seus arquivos WebP e escolha JPG. Dá para converter uma ou várias de uma vez e baixar tudo em um ZIP.",
        },
        {
          question: "Por que usar WebP no meu site?",
          answer:
            "Uma foto em WebP costuma pesar bem menos que em JPG com qualidade parecida, então seu site carrega mais rápido.",
        },
        {
          question: "Perco qualidade ao converter?",
          answer:
            "Ao passar para JPG ou WebP, você escolhe a qualidade. O PNG não perde qualidade, mas o arquivo fica mais pesado.",
        },
      ],
    },
    heic: {
      title: "HEIC: converta fotos do iPhone para JPG grátis",
      description:
        "Converta fotos HEIC do iPhone para JPG, PNG ou PDF. Você também pode comprimir, recortar e remover o fundo. Grátis, sem cadastro e sem enviar as fotos.",
      h1: "Fotos HEIC do iPhone",
      lead: "Passe as fotos HEIC do iPhone para JPG ou PDF, comprima ou recorte. Elas abrem no seu navegador, sem instalar nem enviar nada.",
      faqs: [
        {
          question: "O que é um arquivo HEIC?",
          answer:
            "É o formato em que o iPhone salva as fotos. Pesa pouco, mas muitos programas e sites não abrem esse formato, por isso vale a pena passar para JPG.",
        },
        {
          question: "Posso converter muitas fotos HEIC de uma vez?",
          answer: "Sim. Abra HEIC para JPG, arraste todas as fotos e baixe tudo junto em um ZIP.",
        },
        {
          question: "Minhas fotos são enviadas?",
          answer: "Não. As fotos são convertidas no seu navegador e nunca saem do seu dispositivo.",
        },
      ],
    },
    svg: {
      title: "SVG: converta para PNG e otimize grátis",
      description:
        "Converta SVG para PNG, JPG ou WebP, otimize o código e crie favicons, QR Codes e códigos de barras em SVG. Grátis, no seu navegador e sem enviar arquivos.",
      h1: "Ferramentas para SVG",
      lead: "Passe um SVG para PNG, JPG ou WebP em alta resolução, limpe o código ou crie favicons, QR Codes e códigos de barras em SVG.",
      faqs: [
        {
          question: "Como converto um SVG para PNG?",
          answer: "Abra Converter e otimizar SVG, cole ou arraste seu SVG, escolha a escala e baixe o PNG.",
        },
        {
          question: "O que é um SVG?",
          answer:
            "É uma imagem feita de formas, e não de pixels, então fica nítida em qualquer tamanho. É ideal para logos, ícones e QR Codes.",
        },
        {
          question: "Posso baixar um QR Code em SVG?",
          answer: "Sim. No gerador de QR Code e no de código de barras, você baixa em PNG ou SVG.",
        },
      ],
    },
    mp4: {
      title: "MP4: comprima, corte e converta vídeos grátis",
      description:
        "Ferramentas grátis para MP4: comprimir, cortar, juntar e converter vídeos, vídeo para MP3, vídeo para GIF e transcrever. Tudo no seu navegador.",
      h1: "Ferramentas para vídeos MP4",
      lead: "Comprima um vídeo para mandar pelo WhatsApp, corte, extraia o áudio em MP3 ou transforme em texto. Sem enviar o vídeo para lugar nenhum.",
      faqs: [
        {
          question: "Como reduzo o tamanho de um vídeo para o WhatsApp?",
          answer:
            "Abra Comprimir vídeo, arraste seu vídeo e baixe uma versão mais leve para mandar pelo WhatsApp ou por e-mail.",
        },
        {
          question: "Posso converter um vídeo MOV do iPhone para MP4?",
          answer:
            "Sim, com Converter vídeo. Ele passa vídeos MOV, MKV ou WebM para MP4, para você ver em qualquer aparelho.",
        },
        {
          question: "Meu vídeo é enviado para a internet?",
          answer:
            "Não. O vídeo é processado no seu navegador e nunca sai do seu dispositivo. Um vídeo longo pode demorar mais, dependendo da potência do seu celular ou computador.",
        },
      ],
    },
    mp3: {
      title: "MP3: converta, corte e junte áudios grátis",
      description:
        "Ferramentas grátis para MP3: vídeo para MP3, áudios do WhatsApp para MP3, cortar, juntar, remover ruído e transcrever áudio em texto. Sem enviar arquivos.",
      h1: "Ferramentas para áudios MP3",
      lead: "Extraia o MP3 de um vídeo, passe áudios do WhatsApp para MP3, corte uma música ou transforme um áudio em texto.",
      faqs: [
        {
          question: "Como converto um áudio do WhatsApp para MP3?",
          answer: "Abra Converter áudio, arraste o áudio e escolha MP3.",
        },
        {
          question: "Posso extrair o áudio de um vídeo?",
          answer: "Sim. Vídeo para MP3 salva o áudio do seu vídeo em MP3, M4A ou WAV.",
        },
        {
          question: "Como transformo um áudio em texto?",
          answer:
            "Transcrever áudio em texto usa um modelo de IA que roda no seu dispositivo. Você pode copiar o texto ou baixar legendas SRT e VTT.",
        },
      ],
    },
    json: {
      title: "JSON: formate, valide e converta grátis",
      description:
        "Ferramentas grátis para JSON: formatar e validar, JSON para CSV, CSV para JSON, JSON para YAML ou TOML e decodificar JWT. Seus dados ficam no seu aparelho.",
      h1: "Ferramentas para JSON",
      lead: "Formate e valide JSON, converta em CSV para o Excel ou em YAML, ou veja o que diz um JWT. Seus dados não saem do seu navegador.",
      faqs: [
        {
          question: "Como encontro o erro em um JSON?",
          answer: "Cole seu JSON em Formatar JSON: se não for válido, ele mostra em que linha está o erro.",
        },
        {
          question: "Posso passar um JSON para o Excel?",
          answer: "Sim, com Converter CSV e JSON. Ele transforma seu JSON em um CSV pronto para abrir no Excel.",
        },
        {
          question: "É seguro colar dados privados?",
          answer: "Sim. Tudo é processado no seu navegador e nada é enviado para um servidor, nem mesmo tokens ou chaves.",
        },
      ],
    },
    csv: {
      title: "CSV e Excel: abra, filtre e converta grátis",
      description:
        "Abra arquivos CSV e Excel no seu navegador: filtre, ordene, remova duplicados e exporte para Excel, CSV ou JSON. Grátis e sem enviar seus dados.",
      h1: "CSV e Excel",
      lead: "Abra um CSV ou um Excel, filtre, ordene e remova linhas repetidas, ou converta para JSON. Sem instalar o Excel e sem enviar seus dados.",
      faqs: [
        {
          question: "Posso abrir um CSV sem o Excel?",
          answer:
            "Sim. O visualizador de CSV e Excel abre o arquivo no seu navegador para você filtrar, ordenar e remover linhas repetidas.",
        },
        {
          question: "Como converto um CSV para JSON?",
          answer: "Abra Converter CSV e JSON, cole seu CSV ou escolha o arquivo e depois copie ou baixe o JSON.",
        },
        {
          question: "Funciona com arquivos do Excel?",
          answer: "Sim. Ele abre arquivos XLSX, mesmo com várias abas, e exporta para CSV, Excel ou JSON.",
        },
      ],
    },
    qr: {
      title: "QR Code: crie e leia QR Codes grátis",
      description:
        "Crie QR Codes grátis para links, Wi-Fi e WhatsApp em PNG ou SVG, leia QR Codes com a câmera ou de uma imagem e gere códigos de barras.",
      h1: "QR Codes",
      lead: "Crie QR Codes para links, Wi-Fi ou WhatsApp, leia com a câmera ou de uma foto e faça códigos de barras.",
      faqs: [
        {
          question: "Os QR Codes do frikit expiram?",
          answer:
            "Não. O QR Code guarda seu link ou texto dentro do próprio código, sem passar por nenhum servidor, então funciona para sempre.",
        },
        {
          question: "Como faço um QR Code para o meu Wi-Fi?",
          answer:
            "No gerador de QR Code, escolha Wi-Fi, digite o nome e a senha da rede e baixe o QR Code. Ao escanear, o celular se conecta.",
        },
        {
          question: "Posso ler um QR Code de uma foto?",
          answer: "Sim. O leitor de QR Code lê QR Codes e códigos de barras com a câmera ou de uma imagem.",
        },
      ],
    },
    word: {
      title: "Word e DOCX: converta PDF em Word e Word em PDF",
      description:
        "Converta PDF em Word editável (.docx) e documentos Word em PDF no navegador. Também faça OCR e edite PDFs grátis e sem enviar seus arquivos.",
      h1: "Documentos Word e DOCX",
      lead: "Transforme um PDF em Word editável (.docx) ou converta seu arquivo Word em PDF na hora. Tudo roda no seu navegador, sem enviar nada.",
      faqs: [
        {
          question: "Como converto um PDF em Word editável?",
          answer: "Abra PDF para Word e Word para PDF, solte seu arquivo PDF e baixe o .docx pronto para editar no Word ou Google Docs.",
        },
        {
          question: "E se o meu PDF for escaneado ou foto?",
          answer: "Use primeiro o OCR de PDF escaneado para reconhecer o texto localmente e criar um PDF pesquisável.",
        },
        {
          question: "Meus arquivos Word são enviados para algum servidor?",
          answer: "Não. Toda a leitura e conversão entre .docx e PDF acontece apenas no seu navegador.",
        },
      ],
    },
  },
  topics: {
    video: {
      title: "Editar vídeo grátis: comprima, corte e converta",
      description:
        "Ferramentas grátis para vídeo: comprimir, cortar, juntar, converter para MP4, transformar em GIF ou MP3 e gravar a tela. No navegador, sem enviar nada.",
      h1: "Ferramentas para vídeo",
      lead: "Comprima um vídeo para o WhatsApp, corte, junte com outros ou tire o áudio. Tudo acontece no seu navegador, então seus vídeos não são enviados para lugar nenhum.",
      faqs: [
        {
          question: "Posso editar vídeos sem instalar nada?",
          answer:
            "Sim. Abra a ferramenta que você precisa, solte o vídeo e baixe o resultado. Funciona no navegador do computador ou do celular.",
        },
        {
          question: "Como junto vários vídeos em um só?",
          answer: "Abra Juntar vídeos, solte os arquivos, coloque na ordem que quiser e baixe um único vídeo.",
        },
        {
          question: "Posso gravar a tela com a minha voz?",
          answer: "Sim. Gravar tela grava a tela inteira, uma janela ou uma aba, com ou sem o som do microfone.",
        },
      ],
    },
    audio: {
      title: "Editar áudio grátis: converta, corte e junte áudios",
      description:
        "Ferramentas grátis para áudio: converter para MP3, cortar e juntar áudios, remover ruído, gravar sua voz e transformar áudio em texto. Tudo no navegador.",
      h1: "Ferramentas para áudio",
      lead: "Converta áudios do WhatsApp em MP3, corte uma música, junte vários áudios ou limpe o ruído. Seus áudios não saem do seu dispositivo.",
      faqs: [
        {
          question: "Como removo o ruído de fundo de um áudio?",
          answer:
            "Abra Remover ruído de áudio e solte o arquivo. Um modelo de IA limpa o ruído no seu dispositivo e você baixa o áudio limpo.",
        },
        {
          question: "Posso gravar minha voz e baixar em MP3?",
          answer: "Sim. O gravador de voz usa o microfone do seu dispositivo e salva a gravação em MP3 ou M4A.",
        },
        {
          question: "Meus áudios são enviados?",
          answer: "Não. Tudo é processado no seu navegador e seus áudios nunca saem do seu dispositivo.",
        },
      ],
    },
    excel: {
      title: "Excel online grátis: abra e converta planilhas",
      description:
        "Abra arquivos Excel e CSV sem instalar nada, converta planilhas em PDF, passe tabelas de PDF e faturas XML para Excel. Grátis e sem enviar arquivos.",
      h1: "Ferramentas para Excel",
      lead: "Abra e filtre um Excel no navegador, converta-o em PDF, extraia as tabelas de um PDF para Excel ou passe suas faturas XML para uma planilha.",
      faqs: [
        {
          question: "Posso abrir um arquivo do Excel sem ter o Excel?",
          answer:
            "Sim. O visualizador de CSV e Excel abre arquivos XLSX no navegador, mesmo com várias abas, para filtrar, ordenar e exportar.",
        },
        {
          question: "Como passo um extrato em PDF para Excel?",
          answer: "Abra PDF para Excel e CSV e solte o PDF. Ele encontra as tabelas de cada página e você baixa um arquivo .xlsx ou CSV.",
        },
        {
          question: "Como converto uma planilha do Excel em PDF?",
          answer: "Abra Excel para PDF, escolha as abas e o papel e baixe o PDF. Tudo acontece no seu navegador: seus arquivos não saem do seu aparelho.",
        },
      ],
    },
    factura: {
      title: "Faturas grátis: abra XML, crie orçamentos e recibos",
      description:
        "Abra NF-e e faturas XML da SUNAT, do SAT (CFDI), da DIAN, do SII e do SRI em PDF, crie orçamentos e recibos em PDF e escreva valores por extenso.",
      h1: "Ferramentas para faturas",
      lead: "Abra a fatura eletrônica em XML e passe para PDF ou Excel, crie um orçamento ou um recibo em PDF e escreva o valor por extenso.",
      faqs: [
        {
          question: "Como passo uma fatura XML para PDF?",
          answer:
            "Abra Ver fatura eletrônica XML e solte o arquivo. Funciona com NF-e e com faturas da SUNAT, do SAT (CFDI), da DIAN, do SII e do SRI, e você baixa o PDF ou um Excel.",
        },
        {
          question: "Posso criar um recibo em PDF?",
          answer:
            "Sim. Criar orçamento ou recibo PDF monta orçamentos, recibos e faturas com seu logo e impostos. Não substitui a nota fiscal eletrônica.",
        },
        {
          question: "Como escrevo um valor por extenso?",
          answer: "Use Número por extenso: digite o valor, escolha a moeda e copie o texto pronto para o recibo ou o cheque.",
        },
      ],
    },
    password: {
      title: "Senhas: gere senhas fortes e proteja seus PDFs",
      description:
        "Crie senhas fortes e aleatórias, coloque senha em um PDF ou tire a senha de um PDF seu. Grátis e no seu navegador: nada é enviado para a internet.",
      h1: "Ferramentas para senhas",
      lead: "Gere uma senha forte do tamanho que quiser, proteja um PDF com senha ou tire a senha de um PDF seu.",
      faqs: [
        {
          question: "As senhas que eu gero ficam salvas em algum lugar?",
          answer:
            "Não. Elas são criadas no seu navegador com um gerador aleatório seguro e não são enviadas nem salvas em nenhum servidor.",
        },
        {
          question: "Como coloco senha em um PDF?",
          answer: "Abra Proteger PDF, solte o arquivo e digite a senha duas vezes. O PDF que você baixa pede essa senha para abrir.",
        },
        {
          question: "Posso tirar a senha de um PDF?",
          answer:
            "Sim, se você souber a senha. Desbloquear PDF remove a senha ou as restrições para copiar e imprimir, e a senha não sai do seu navegador.",
        },
      ],
    },
    whatsapp: {
      title: "WhatsApp: crie links e converta áudio em MP3 grátis",
      description:
        "Crie um link direto e um QR do WhatsApp, converta áudios em MP3 ou em texto e comprima vídeos para enviar. Grátis e sem enviar seus arquivos.",
      h1: "Ferramentas para WhatsApp",
      lead: "Monte um link wa.me com mensagem, passe um áudio para MP3 ou para texto e diminua o tamanho de um vídeo antes de mandar.",
      faqs: [
        {
          question: "Como crio um link direto para o meu WhatsApp?",
          answer:
            "Abra Link e QR do WhatsApp, escolha o país e digite seu número. Se quiser, adicione uma mensagem. Você copia o link wa.me ou baixa o QR code.",
        },
        {
          question: "Posso transformar um áudio do WhatsApp em texto?",
          answer: "Sim. Transcrever áudio em texto transforma áudios em texto com um modelo de IA que roda no seu dispositivo.",
        },
        {
          question: "Como mando um vídeo pesado pelo WhatsApp?",
          answer: "Abra Comprimir vídeo, solte o vídeo e baixe uma versão mais leve, que é enviada mais rápido.",
        },
      ],
    },
    "us-visa-photo": {
      title: "Foto do visto americano de 600 × 600 px",
      description:
        "Recorte a foto do visto dos EUA em formato quadrado, coloque fundo branco e deixe em JPG de 600 × 600 px e até 240 KB para o DS-160. Grátis.",
      h1: "Foto para o visto dos EUA",
      lead: "Prepare a foto digital do formulário DS-160: quadrada, colorida, com fundo branco e em um JPG de até 240 KB.",
      faqs: [
        {
          question: "Qual é o tamanho da foto digital do visto?",
          answer:
            "Ela é quadrada, de 600 × 600 a 1200 × 1200 px, colorida e em JPG de até 240 KB. Algumas embaixadas aceitam arquivos maiores: confira a página da sua.",
        },
        {
          question: "Como recorto a foto do visto?",
          answer:
            "Abra Foto 3x4 e de passaporte e escolha «Visto dos EUA» em «Tamanho». Ajuste o corte até a cabeça preencher o oval, escolha «Branco» em «Fundo» e «Só a foto» em «Formato»: você baixa um JPG de 600 × 600 px.",
        },
        {
          question: "E se a foto passar de 240 KB?",
          answer:
            "Abra Pronto para enviar e escolha «Foto do visto (DS-160)» em «Procedimento»: a foto fica quadrada, com 600 × 600 px e abaixo de 240 KB, sem compressão acima de 20:1. Fundo, pose e óculos não são verificados: isso fica com você.",
        },
      ],
    },
  },
  categories: {
    pdf: { title: "PDF: junte, comprima e edite PDF grátis", h1: "Ferramentas para PDF" },
    images: { title: "Imagens: comprima, recorte e remova o fundo grátis", h1: "Ferramentas para imagens" },
    media: { title: "Vídeo e áudio: comprima, corte e converta grátis", h1: "Ferramentas para vídeo e áudio" },
    text: { title: "Texto: conte palavras, compare e limpe texto grátis", h1: "Ferramentas para texto" },
    data: { title: "Dados e arquivos: CSV, Excel, JSON e ZIP grátis", h1: "Ferramentas para dados e arquivos" },
    calculators: { title: "Calculadoras de porcentagem, IVA e empréstimos", h1: "Calculadoras online" },
    documents: { title: "Documentos: valide RUC, RFC, CURP e crie recibos", h1: "Documentos e validadores" },
    generators: { title: "Geradores de QR Code, código de barras e senhas", h1: "Geradores online" },
    dev: { title: "Ferramentas para programar: JSON, JWT, Base64", h1: "Ferramentas para programar" },
  },
};
