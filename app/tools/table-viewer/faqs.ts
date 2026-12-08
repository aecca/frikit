import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo abro un archivo Excel o CSV sin tener Excel?",
      answer:
        "Arrastra tu archivo .xlsx, .csv o .tsv, o pulsa «Elegir archivo». La tabla aparece al instante y, si el Excel tiene varias hojas, cambias entre ellas arriba. Usa el buscador para filtrar en todas las columnas y pulsa un encabezado para ordenar.",
    },
    {
      question: "¿Cómo paso un Excel a CSV o un CSV a Excel?",
      answer:
        "Abre el archivo y descárgalo con «Excel (.xlsx)», «CSV» o «JSON». En «Separador del CSV» eliges coma, punto y coma, tabulación o barra vertical. Se descarga lo que ves: con el filtro, el orden y sin duplicados si marcaste «Quitar duplicados».",
    },
    {
      question: "¿Por qué no se abre mi archivo .xls o mi Excel con contraseña?",
      answer:
        "Los .xls antiguos y los Excel con contraseña no se abren aquí. Guarda el .xls como .xlsx o .csv en Excel o LibreOffice, o quita la contraseña y vuelve a abrirlo. En los CSV, la codificación (UTF-8 o Windows-1252) y el separador se detectan solos.",
    },
    {
      question: "¿Mi archivo se sube a algún servidor?",
      answer:
        "No. El archivo se abre, se filtra y se convierte en tu navegador, sin enviarse a ningún servidor. Tampoco queda guardado: al cerrar la página, se descarta.",
    },
  ],
  pt: [
    {
      question: "Como abro um arquivo Excel ou CSV sem ter o Excel?",
      answer:
        "Arraste seu arquivo .xlsx, .csv ou .tsv, ou clique em «Escolher arquivo». A tabela aparece na hora e, se o Excel tiver várias abas, você troca entre elas no topo. Use a busca para filtrar em todas as colunas e clique em um cabeçalho para ordenar.",
    },
    {
      question: "Como converto Excel para CSV ou CSV para Excel?",
      answer:
        "Abra o arquivo e baixe com «Excel (.xlsx)», «CSV» ou «JSON». Em «Separador do CSV» você escolhe vírgula, ponto e vírgula, tabulação ou barra vertical. O download sai como você vê: com o filtro, a ordem e sem duplicados se marcou «Remover duplicados».",
    },
    {
      question: "Por que meu arquivo .xls ou meu Excel com senha não abre?",
      answer:
        "Arquivos .xls antigos e Excel com senha não abrem aqui. Salve o .xls como .xlsx ou .csv no Excel ou no LibreOffice, ou remova a senha e abra de novo. Nos CSV, a codificação (UTF-8 ou Windows-1252) e o separador são detectados sozinhos.",
    },
    {
      question: "Meu arquivo é enviado para algum servidor?",
      answer:
        "Não. O arquivo é aberto, filtrado e convertido no seu navegador, sem ser enviado a nenhum servidor. Ele também não fica salvo: ao fechar a página, é descartado.",
    },
  ],
  en: [
    {
      question: "How do I open an Excel or CSV file without Excel?",
      answer:
        "Drop your .xlsx, .csv or .tsv file, or press “Choose file”. The table shows up right away and, if the workbook has several sheets, you switch between them at the top. Use the search box to filter across all columns and click a header to sort.",
    },
    {
      question: "How do I convert Excel to CSV or CSV to Excel?",
      answer:
        "Open the file and download it with “Excel (.xlsx)”, “CSV” or “JSON”. Under “CSV separator” you pick comma, semicolon, tab or pipe. The download matches what you see: filtered, sorted and without duplicates if you ticked “Remove duplicates”.",
    },
    {
      question: "Why won't my .xls file or password-protected Excel file open?",
      answer:
        "Old .xls files and password-protected workbooks can't be opened here. Save the .xls as .xlsx or .csv in Excel or LibreOffice, or remove the password and open it again. For CSV files, the encoding (UTF-8 or Windows-1252) and the separator are detected automatically.",
    },
    {
      question: "Is my file uploaded to a server?",
      answer:
        "No. The file is opened, filtered and converted in your browser, and it's never sent to a server. It isn't saved either: once you close the page, it's gone.",
    },
  ],
};
