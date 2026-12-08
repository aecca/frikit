import type { FaqItem } from "~/lib/faq";
import type { Lang } from "~/lib/paths";

export const faqs: Record<Lang, FaqItem[]> = {
  es: [
    {
      question: "¿Cómo abro un archivo SQLite o CSV y le hago consultas SQL?",
      answer:
        "Usa «Abrir .sqlite / CSV» y elige una base .sqlite o .db, o un CSV o Excel. Escribe tu consulta y usa «Ejecutar» o ⌘/Ctrl + Enter. Descarga el resultado con «Exportar resultado Excel», CSV o JSON.",
    },
    {
      question: "¿Puedo cruzar varios CSV o Excel con JOIN?",
      answer:
        "Sí. Cada archivo que importas entra como una tabla de la misma base, y cada hoja de un Excel es otra tabla, con los números y las fechas en su tipo. Los .xls antiguos y los Excel con contraseña no se pueden importar.",
    },
    {
      question: "¿Puedo modificar la base y guardar los cambios?",
      answer:
        "Sí, con INSERT, UPDATE, CREATE TABLE y otras órdenes de SQLite. Tu archivo original no cambia: descarga la base modificada con «Guardar base .sqlite». La tabla muestra hasta cien mil filas, pero las descargas traen todas.",
    },
    {
      question: "¿Mis datos se suben a algún servidor?",
      answer:
        "No. SQLite corre dentro de tu navegador, así que tus archivos y tus consultas no salen de tu equipo. La primera vez que abres la herramienta, se descarga el motor SQLite desde frikit.",
    },
  ],
  pt: [
    {
      question: "Como abro um arquivo SQLite ou CSV e faço consultas SQL?",
      answer:
        "Use «Abrir .sqlite / CSV» e escolha um banco .sqlite ou .db, ou um CSV ou Excel. Escreva a consulta e use «Executar» ou ⌘/Ctrl + Enter. Baixe o resultado com «Exportar resultado Excel», CSV ou JSON.",
    },
    {
      question: "Posso cruzar vários CSV ou Excel com JOIN?",
      answer:
        "Sim. Cada arquivo importado vira uma tabela no mesmo banco, e cada aba de um Excel vira outra tabela, com números e datas no tipo certo. Arquivos .xls antigos e Excel com senha não podem ser importados.",
    },
    {
      question: "Posso alterar o banco e salvar as mudanças?",
      answer:
        "Sim, com INSERT, UPDATE, CREATE TABLE e outros comandos do SQLite. Seu arquivo original não muda: baixe o banco alterado com «Salvar banco .sqlite». A tabela mostra até cem mil linhas, mas os downloads trazem todas.",
    },
    {
      question: "Meus dados são enviados para algum servidor?",
      answer:
        "Não. O SQLite roda dentro do seu navegador, então seus arquivos e consultas não saem do seu aparelho. Na primeira vez que você abre a ferramenta, o motor do SQLite é baixado do frikit.",
    },
  ],
  en: [
    {
      question: "How do I open a SQLite or CSV file and run SQL queries?",
      answer:
        "Use “Open .sqlite / CSV” and choose a .sqlite or .db database, or a CSV or Excel file. Type your query and use “Run” or ⌘/Ctrl + Enter. Download the result with “Export result to Excel”, CSV or JSON.",
    },
    {
      question: "Can I join several CSV or Excel files?",
      answer:
        "Yes. Each file you import becomes a table in the same database, and each sheet of an Excel file becomes its own table, with numbers and dates keeping their type. Old .xls files and password-protected Excel files can't be imported.",
    },
    {
      question: "Can I change the database and save my changes?",
      answer:
        "Yes, with INSERT, UPDATE, CREATE TABLE and other SQLite statements. Your original file doesn't change: download the edited database with “Save .sqlite database”. The table shows up to 100,000 rows, but downloads include all of them.",
    },
    {
      question: "Is my data uploaded to a server?",
      answer:
        "No. SQLite runs inside your browser, so your files and queries never leave your device. The first time you open the tool, the SQLite engine is downloaded from frikit.",
    },
  ],
};
