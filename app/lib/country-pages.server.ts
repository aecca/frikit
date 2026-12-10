import { allMessages } from "~/i18n/all.server";
import { type Country, countries } from "./country";
import { type DataPath, type Entry, isDataPath, readData, sourcesOf, startOf } from "./country-data";
import type { CountrySources, SourceGroup, SourceRow, SourceSite } from "./country-pages";
import type { Field } from "./link-state";
import { htmlLang, type Lang, type Localized } from "./paths";
import { dataFolderUrl } from "./project";
import { tools } from "./registry";
import type { ToolId, ToolInfo } from "./types";

const files = import.meta.glob<unknown>("../../data/*/*.json", { eager: true, import: "default" });

const links = import.meta.glob<Record<string, Field<unknown>>>("../tools/*/link.ts", { eager: true, import: "linkFields" });

export const topics = ["labor", "income-tax", "vat", "holidays", "credit-cards", "tax-calendar", "procedures"] as const;

export type Topic = (typeof topics)[number];

function words(es: string, pt: string, en: string): Localized<string> {
  return { es, pt, en };
}

const topicNames: Record<Exclude<Topic, "vat">, Localized<string>> = {
  labor: words("Trabajo y sueldos", "Trabalho e salários", "Work and pay"),
  "income-tax": words("Impuesto a la renta", "Imposto de renda", "Income tax"),
  holidays: words("Feriados", "Feriados", "Public holidays"),
  "credit-cards": words("Tarjetas de crédito", "Cartões de crédito", "Credit cards"),
  "tax-calendar": words("Vencimientos de SUNAT", "Vencimentos da SUNAT", "SUNAT due dates"),
  procedures: words("Trámites en línea", "Procedimentos on-line", "Online procedures"),
};

const vatRow = words("Tasa general", "Alíquota geral", "Standard rate");

const holidayRows = {
  calendar: words("Calendario oficial", "Calendário oficial", "Official calendar"),
  optional: words("Días no laborables", "Pontos facultativos", "Optional days off"),
  moved: words("Feriados trasladados", "Feriados transferidos", "Moved holidays"),
};

const minimumPayment = words("Pago mínimo", "Pagamento mínimo", "Minimum payment");
const minimumWage = words("Salario mínimo", "Salário mínimo", "Minimum wage");
const vacation = words("Vacaciones", "Férias", "Vacation");
const notice = words("Preaviso", "Aviso prévio", "Notice");
const probation = words("Período de prueba", "Período de experiência", "Probation period");
const severance = words("Indemnización por despido", "Indenização por demissão", "Severance pay");
const monthlyWithholding = words("Retención mensual", "Retenção mensal", "Monthly withholding");
const taxBrackets = words("Tabla del impuesto", "Tabela do imposto", "Tax brackets");

export const fieldNames: Partial<Record<DataPath, Record<string, Localized<string>>>> = {
  "ar/income-tax.json": {
    deductions: words("Deducciones personales", "Deduções pessoais", "Personal allowances"),
    brackets: words("Escala de Ganancias", "Tabela do imposto de renda", "Income tax brackets"),
    withholding: monthlyWithholding,
  },
  "ar/labor.json": {
    sac: words("Aguinaldo (SAC)", "Aguinaldo (SAC)", "Aguinaldo (SAC)"),
    vacations: vacation,
    notice,
    severance,
    probationMonths: probation,
    contributions: words("Aportes del empleado", "Contribuições do empregado", "Employee contributions"),
    contributionBase: words("Base mínima y máxima de aportes", "Base mínima e máxima de contribuição", "Contribution floor and cap"),
  },
  "br/income-tax.json": {
    monthlyWithholding: words("Tabla mensual del IRRF", "Tabela mensal do IRRF", "Monthly IRRF table"),
    simplifiedDiscount: words("Descuento simplificado", "Desconto simplificado", "Simplified deduction"),
    dependentDeduction: words("Deducción por dependiente", "Dedução por dependente", "Dependent deduction"),
    reduction: words("Reducción del IRRF", "Redução do IRRF", "IRRF reduction"),
  },
  "br/labor.json": {
    inss: words("INSS", "INSS", "INSS"),
    fgts: words("FGTS", "FGTS", "FGTS"),
    notice,
    vacations: vacation,
    thirteenthSalary: words("13.º salario", "13º salário", "13th salary"),
  },
  "cl/income-tax.json": {
    utm: words("UTM", "UTM", "UTM"),
    monthlyBrackets: words("Impuesto único de segunda categoría", "Imposto único de segunda categoria", "Monthly income tax"),
  },
  "cl/labor.json": {
    pension: words("AFP", "AFP", "Pension (AFP)"),
    health: words("Salud", "Saúde", "Health"),
    unemploymentInsurance: words("Seguro de cesantía", "Seguro-desemprego", "Unemployment insurance"),
    minimumWage: words("Ingreso mínimo mensual", "Salário mínimo", "Minimum wage"),
    gratification: words("Gratificación legal", "Gratificação legal", "Statutory bonus"),
    severancePay: words("Indemnización por años de servicio", "Indenização por tempo de serviço", "Severance pay"),
    notice,
    dismissalSurcharge: words("Recargos por despido injustificado", "Acréscimos por demissão injustificada", "Surcharges for unfair dismissal"),
    vacation: words("Feriado anual", "Férias anuais", "Annual leave"),
    previousMonthUf: words("UF", "UF", "UF"),
  },
  "co/income-tax.json": {
    uvt: words("UVT", "UVT", "UVT"),
    exemptLaborIncome: words("Renta laboral exenta", "Renda do trabalho isenta", "Exempt labor income"),
    monthlyWithholding: words("Retención en la fuente", "Retenção na fonte", "Withholding tax"),
  },
  "co/labor.json": {
    minimumWage,
    health: words("Aporte a salud", "Contribuição de saúde", "Health contribution"),
    pension: words("Aporte a pensión", "Contribuição previdenciária", "Pension contribution"),
    solidarityFund: words("Fondo de solidaridad pensional", "Fundo de solidariedade previdenciária", "Pension solidarity fund"),
    benefits: words("Prima de servicios y cesantías", "Prima de serviços e cesantías", "Service bonus and severance fund"),
    transportAllowance: words("Auxilio de transporte", "Auxílio-transporte", "Transport allowance"),
    vacationDays: vacation,
    payDates: words("Fechas de pago de prima y cesantías", "Datas de pagamento", "Pay dates"),
    dismissal: severance,
    earlierDismissal: words("Indemnización con la tabla anterior", "Indenização pela tabela anterior", "Severance under the earlier table"),
    probationMonths: probation,
  },
  "ec/income-tax.json": {
    brackets: taxBrackets,
    personalExpenses: words("Gastos personales", "Despesas pessoais", "Personal expenses"),
    basicBasket: words("Canasta básica familiar", "Cesta básica familiar", "Basic family basket"),
    withholding: monthlyWithholding,
  },
  "ec/labor.json": {
    basicWage: words("Salario básico unificado", "Salário básico unificado", "Unified basic wage"),
    thirteenthPay: words("Décimo tercer sueldo", "Décimo terceiro salário", "13th pay"),
    fourteenthPay: words("Décimo cuarto sueldo", "Décimo quarto salário", "14th pay"),
    vacations: vacation,
    trialDays: probation,
    noticeDays: words("Desahucio", "Aviso de saída (desahucio)", "Notice (desahucio)"),
    desahucioBonus: words("Bonificación por desahucio", "Bonificação por desahucio", "Desahucio bonus"),
    dismissal: words("Despido intempestivo", "Demissão sem justa causa", "Unfair dismissal"),
    noNoticeDays: words("Renuncia sin aviso", "Saída sem aviso", "Quitting without notice"),
    reserveFund: words("Fondo de reserva", "Fundo de reserva", "Reserve fund"),
    iessPersonal: words("Aporte personal al IESS", "Contribuição pessoal ao IESS", "IESS personal contribution"),
  },
  "mx/credit-cards.json": { minimumPayment },
  "mx/income-tax.json": {
    vacationBonusExemption: words("Prima vacacional exenta", "Prêmio de férias isento", "Tax-free vacation premium"),
    monthlyWithholding: words("Tarifa mensual del ISR", "Tabela mensal do ISR", "Monthly ISR table"),
    yearEndBonusExemption: words("Aguinaldo exento", "Aguinaldo isento", "Tax-free aguinaldo"),
  },
  "mx/labor.json": {
    minimumWage,
    vacations: vacation,
    vacationBonus: words("Prima vacacional", "Prêmio de férias", "Vacation premium"),
    yearEndBonus: words("Aguinaldo", "Aguinaldo", "Aguinaldo"),
    yearEndBonusPayBefore: words("Fecha límite del aguinaldo", "Prazo do aguinaldo", "Aguinaldo deadline"),
    dailyWageDivisor: words("Salario diario", "Salário diário", "Daily wage"),
    seniorityPremium: words("Prima de antigüedad", "Prêmio por antiguidade", "Seniority premium"),
    dismissal: severance,
    imss: words("Cuotas del IMSS", "Contribuições ao IMSS", "IMSS contributions"),
    uma: words("UMA", "UMA", "UMA"),
  },
  "pe/credit-cards.json": { minimumPayment },
  "pe/income-tax.json": {
    uit: words("UIT", "UIT", "UIT"),
    employmentDeduction: words("Deducción de rentas de trabajo", "Dedução da renda do trabalho", "Employment income deduction"),
    employmentBrackets: words("Tasas de quinta categoría", "Alíquotas de quinta categoria", "Employment income tax rates"),
    feeWithholding: words("Retención de cuarta categoría", "Retenção de quarta categoria", "Fee receipt withholding"),
    feeSuspensionLimit: words("Suspensión de retenciones de cuarta", "Suspensão da retenção de quarta", "Withholding suspension"),
  },
  "pe/labor.json": {
    minimumWage: words("Remuneración mínima vital", "Salário mínimo", "Minimum wage"),
    familyAllowance: words("Asignación familiar", "Abono familiar", "Family allowance"),
    gratification: words("Gratificaciones", "Gratificações", "Gratificaciones"),
    gratificationBonus: words("Bonificación extraordinaria", "Bonificação extraordinária", "Extraordinary bonus"),
    cts: words("CTS", "CTS", "CTS"),
    vacationDays: vacation,
    probationMonths: probation,
    dismissal: words("Despido arbitrario", "Demissão arbitrária", "Unfair dismissal"),
    smallCompany: words("Pequeña empresa", "Pequena empresa", "Small business"),
    microCompany: words("Microempresa", "Microempresa", "Microbusiness"),
    pension: words("ONP y AFP", "ONP e AFP", "ONP and AFP"),
    afpInsurancePremium: words("Prima de seguro AFP", "Prêmio de seguro da AFP", "AFP insurance premium"),
  },
  "pe/tax-calendar.json": {
    declaration: words("Declaración mensual", "Declaração mensal", "Monthly return"),
    registers: words("Registros electrónicos", "Livros eletrônicos", "Electronic registers"),
    published: words("Cronogramas publicados", "Cronogramas publicados", "Published schedules"),
  },
  "uy/income-tax.json": {
    bpc: words("BPC", "BPC", "BPC"),
    monthlyBrackets: words("Franjas del IRPF", "Faixas do IRPF", "IRPF brackets"),
    increase: words("Incremento de la base del IRPF", "Acréscimo na base do IRPF", "IRPF base increase"),
    deductionRate: words("Tasa de las deducciones", "Taxa das deduções", "Deduction rate"),
    childDeduction: words("Deducción por hijos", "Dedução por filhos", "Child deduction"),
  },
  "uy/labor.json": {
    aguinaldo: words("Aguinaldo", "Aguinaldo", "Aguinaldo"),
    aguinaldoPayBy: words("Fechas de pago del aguinaldo", "Datas de pagamento do aguinaldo", "Aguinaldo pay dates"),
    leave: words("Licencia anual", "Férias anuais", "Annual leave"),
    dayWorker: words("Licencia de jornaleros", "Férias de diaristas", "Leave for day workers"),
    vacationPay: words("Salario vacacional", "Salário de férias", "Vacation pay"),
    dismissal: severance,
    dayWorkerDismissal: words("Despido de jornaleros", "Demissão de diaristas", "Dismissal of day workers"),
    domesticDismissal: words("Despido en el trabajo doméstico", "Demissão no trabalho doméstico", "Dismissal of domestic workers"),
    illnessDismissal: words("Despido durante una enfermedad", "Demissão durante doença", "Dismissal during illness"),
    accidentDismissal: words("Despido tras un accidente de trabajo", "Demissão após acidente de trabalho", "Dismissal after a work accident"),
    pregnancyDismissal: words("Despido por embarazo", "Demissão por gravidez", "Dismissal over pregnancy"),
    harassmentDismissal: words("Despido indirecto por acoso sexual", "Rescisão por assédio sexual", "Leaving over sexual harassment"),
    pension: words("Aporte jubilatorio", "Contribuição previdenciária", "Pension contribution"),
    pensionCap: words("Tope del aporte jubilatorio", "Teto da contribuição previdenciária", "Pension contribution cap"),
    fonasa: words("FONASA", "FONASA", "FONASA"),
    frl: words("FRL", "FRL", "FRL"),
  },
};

const sites: { host: string; path?: string; name: string }[] = [
  { host: "elperuano.pe", name: "El Peruano" },
  { host: "sunat.gob.pe", name: "SUNAT" },
  { host: "sbs.gob.pe", name: "SBS" },
  { host: "essalud.gob.pe", name: "EsSalud" },
  { host: "sunedu.gob.pe", name: "SUNEDU" },
  { host: "pj.gob.pe", name: "Poder Judicial" },
  { host: "gob.pe", name: "gob.pe" },
  { host: "dof.gob.mx", name: "DOF" },
  { host: "sat.gob.mx", name: "SAT" },
  { host: "diputados.gob.mx", name: "Cámara de Diputados" },
  { host: "imss.gob.mx", name: "IMSS" },
  { host: "inegi.org.mx", name: "INEGI" },
  { host: "banxico.org.mx", name: "Banxico" },
  { host: "condusef.gob.mx", name: "CONDUSEF" },
  { host: "gob.mx", path: "/conasami/", name: "CONASAMI" },
  { host: "gob.mx", name: "gob.mx" },
  { host: "dian.gov.co", name: "DIAN" },
  { host: "cancilleria.gov.co", name: "Cancillería" },
  { host: "colpensiones.gov.co", name: "Colpensiones" },
  { host: "minhacienda.gov.co", name: "MinHacienda" },
  { host: "alcaldiabogota.gov.co", name: "Alcaldía de Bogotá" },
  { host: "boletinoficial.gob.ar", name: "Boletín Oficial" },
  { host: "infoleg.gob.ar", name: "InfoLEG" },
  { host: "arca.gob.ar", name: "ARCA" },
  { host: "afip.gob.ar", name: "ARCA" },
  { host: "argentina.gob.ar", name: "Argentina.gob.ar" },
  { host: "bcn.cl", name: "BCN" },
  { host: "sii.cl", name: "SII" },
  { host: "dt.gob.cl", name: "Dirección del Trabajo" },
  { host: "spensiones.cl", name: "Superintendencia de Pensiones" },
  { host: "extranjeria.gob.cl", name: "Migraciones" },
  { host: "gob.cl", name: "gob.cl" },
  { host: "sri.gob.ec", name: "SRI" },
  { host: "iess.gob.ec", name: "IESS" },
  { host: "ecuadorencifras.gob.ec", name: "INEC" },
  { host: "finanzas.gob.ec", name: "Ministerio de Finanzas" },
  { host: "corteconstitucional.gob.ec", name: "Corte Constitucional" },
  { host: "presidencia.gob.ec", name: "Presidencia" },
  { host: "vicepresidencia.gob.ec", name: "Vicepresidencia" },
  { host: "produccion.gob.ec", name: "Ministerio de Producción" },
  { host: "salud.gob.ec", name: "Ministerio de Salud" },
  { host: "sot.gob.ec", name: "SOT" },
  { host: "ventanas.gob.ec", name: "Municipio de Ventanas" },
  { host: "planalto.gov.br", name: "Planalto" },
  { host: "receita.fazenda.gov.br", name: "Receita Federal" },
  { host: "gov.br", name: "gov.br" },
  { host: "impo.com.uy", name: "IMPO" },
  { host: "bps.gub.uy", name: "BPS" },
  { host: "poderjudicial.gub.uy", name: "Poder Judicial" },
  { host: "gub.uy", path: "/ministerio-trabajo-seguridad-social/", name: "MTSS" },
  { host: "gub.uy", name: "gub.uy" },
];

export function siteName(url: string): string | undefined {
  const { hostname, pathname } = new URL(url);
  return sites.find((site) => (hostname === site.host || hostname.endsWith(`.${site.host}`)) && (!site.path || pathname.startsWith(site.path)))?.name;
}

type Item = { url: string; start: string };

type Rows = Record<string, Entry<unknown>[]>;

function fileFor(country: Country, topic: Topic): { path: DataPath; data: Rows } | null {
  const path = `${country.toLowerCase()}/${topic}.json`;
  if (!isDataPath(path)) return null;
  return { path, data: readData(path, files[`../../data/${path}`]) as unknown as Rows };
}

function startDay(entry: Entry<unknown>) {
  const date = (entry.value as { date?: unknown } | null)?.date;
  return startOf(entry) || (typeof date === "string" && /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "");
}

function collect(entries: readonly Entry<unknown>[]): Item[] {
  const byUrl = new Map<string, Item>();
  for (const entry of entries) for (const url of sourcesOf(entry)) if (!byUrl.has(url)) byUrl.set(url, { url, start: startDay(entry) });
  return [...byUrl.values()];
}

function unique(values: (string | null)[]): values is string[] {
  return values.every((value) => value !== null) && new Set(values).size === values.length;
}

function utc(day: string) {
  return new Date(`${day}T00:00:00Z`);
}

function qualifiers(items: Item[], lang: Lang): string[] {
  const years = items.map((item) => item.start.slice(0, 4) || null);
  if (unique(years)) return years;
  const month = new Intl.DateTimeFormat(htmlLang[lang], { month: "short", year: "numeric", timeZone: "UTC" });
  const months = items.map((item) => (item.start ? month.format(utc(item.start)) : null));
  if (unique(months)) return months;
  return items.map((_, index) => String(index + 1));
}

function sitesOf(entries: readonly Entry<unknown>[], lang: Lang): SourceSite[] {
  const bySite = new Map<string, Item[]>();
  for (const item of collect(entries)) {
    const name = siteName(item.url) ?? new URL(item.url).hostname.replace(/^www\./, "");
    bySite.set(name, [...(bySite.get(name) ?? []), item]);
  }
  return [...bySite].map(([name, list]) => {
    if (list.length === 1) return { name, url: list[0].url };
    const texts = qualifiers(list, lang);
    return { name, links: list.map((item, index) => ({ url: item.url, text: texts[index] })) };
  });
}

function procedureName(lang: Lang, id: string) {
  const procedures: Record<string, { office: string; name: string } | undefined> = allMessages[lang].tools["ready-to-submit"].ui.procedures;
  const procedure = procedures[id];
  if (!procedure) throw new Error(`No name for the procedure ${id}`);
  return `${procedure.office}: ${procedure.name}`;
}

export function fieldName(path: DataPath, field: string, lang: Lang) {
  const name = fieldNames[path]?.[field];
  if (!name) throw new Error(`No name for ${field} in data/${path}`);
  return name[lang];
}

function holidayName(entry: Entry<unknown>, lang: Lang) {
  const name = (entry.value as { name?: Localized<string> }).name?.[lang];
  if (!name) throw new Error("A holiday without a name");
  return name;
}

function byHoliday(entries: readonly Entry<unknown>[], lang: Lang): SourceRow[] {
  const byName = new Map<string, Entry<unknown>[]>();
  for (const entry of entries) {
    const name = holidayName(entry, lang);
    byName.set(name, [...(byName.get(name) ?? []), entry]);
  }
  return [...byName].map(([label, list]) => ({ label, sites: sitesOf(list, lang) }));
}

function row(label: string, entries: readonly Entry<unknown>[] | undefined, lang: Lang): SourceRow[] {
  return entries?.length ? [{ label, sites: sitesOf(entries, lang) }] : [];
}

const holidaysWord: Partial<Record<Country, string>> = { MX: "Días festivos", CO: "Festivos" };

function holidayGroups(country: Country, data: Rows, lang: Lang): SourceGroup[] {
  const national = {
    key: "holidays",
    label: (lang === "es" ? holidaysWord[country] : undefined) ?? topicNames.holidays[lang],
    rows: [...row(holidayRows.calendar[lang], data.calendar, lang), ...byHoliday(data.holidays, lang), ...row(holidayRows.moved[lang], data.moved, lang)],
  };
  const optional = data.optional?.length ? [{ key: "holidays-optional", label: holidayRows.optional[lang], rows: byHoliday(data.optional, lang) }] : [];
  return [national, ...optional];
}

function vatName(data: Rows, lang: Lang) {
  const tax = (data.vat[data.vat.length - 1].value as { tax: string }).tax;
  return lang === "en" ? `VAT (${tax})` : tax;
}

function groupsOf(country: Country, topic: Topic, path: DataPath, data: Rows, lang: Lang): SourceGroup[] {
  if (topic === "holidays") return holidayGroups(country, data, lang);
  if (topic === "vat") return [{ key: topic, label: vatName(data, lang), rows: row(vatRow[lang], data.vat, lang) }];
  const rows = Object.entries(data).map(([field, entries]) => ({
    label: topic === "procedures" ? procedureName(lang, field) : fieldName(path, field, lang),
    sites: sitesOf(entries, lang),
  }));
  return [{ key: topic, label: topicNames[topic][lang], rows }];
}

function checkedOn(days: string[], lang: Lang) {
  const sorted = [...days].sort();
  const format = new Intl.DateTimeFormat(htmlLang[lang], { dateStyle: "long", timeZone: "UTC" });
  const first = sorted[0];
  const last = sorted[sorted.length - 1];
  return first === last ? format.format(utc(first)) : format.formatRange(utc(first), utc(last));
}

export function countrySources(country: Country, lang: Lang): CountrySources {
  const checked: string[] = [];
  const groups = topics.flatMap((topic) => {
    const file = fileFor(country, topic);
    if (!file) return [];
    for (const entry of Object.values(file.data).flat()) if (entry.checked) checked.push(entry.checked);
    return groupsOf(country, topic, file.path, file.data, lang);
  });
  return { groups, checked: checkedOn(checked, lang), data: dataFolderUrl(country.toLowerCase()) };
}

const dataTools: Partial<Record<ToolId, Topic>> = { "vat-calculator": "vat", "ready-to-submit": "procedures" };

function reach(tool: ToolInfo) {
  return tool.countries?.length ?? countries.length + 1;
}

export function countryTools(country: Country): ToolId[] {
  return tools
    .filter((tool) => {
      const topic = dataTools[tool.id];
      return tool.countries?.includes(country) || (topic !== undefined && isDataPath(`${country.toLowerCase()}/${topic}.json`));
    })
    .sort((first, second) => reach(first) - reach(second))
    .map((tool) => tool.id);
}

export function countryFragment(id: ToolId, country: Country) {
  const field = links[`../tools/${id}/link.ts`]?.country;
  const code = [country, country.toLowerCase()].find((text) => field?.read(text, "en") === text);
  return code ? `#country=${code}` : "";
}

type Copy = { title: string; lead: string };

function copy(title: string, lead: string): Copy {
  return { title, lead };
}

export const countryCopy: Record<Country, Localized<Copy>> = {
  PE: {
    es: copy(
      "Herramientas para Perú: CTS, gratificación y RUC",
      "Calcula tu CTS, gratificación, liquidación y sueldo neto, valida un RUC, lee facturas XML y mira feriados y vencimientos de SUNAT.",
    ),
    pt: copy(
      "Ferramentas para o Peru: CTS, gratificação e RUC",
      "Calcule CTS, gratificação, liquidação e salário líquido, valide um RUC, leia notas XML e veja feriados e vencimentos da SUNAT.",
    ),
    en: copy(
      "Tools for Peru: CTS, gratificación, RUC and IGV",
      "Work out your CTS, gratificación, final pay and net salary, check a RUC, read XML invoices and see holidays and SUNAT due dates.",
    ),
  },
  MX: {
    es: copy(
      "Herramientas para México: aguinaldo, RFC y CURP",
      "Calcula tu aguinaldo, vacaciones, finiquito y sueldo neto, valida RFC, CURP y CLABE, lee facturas CFDI y mira los días festivos.",
    ),
    pt: copy(
      "Ferramentas para o México: aguinaldo, RFC e CURP",
      "Calcule aguinaldo, férias, finiquito e salário líquido, valide RFC, CURP e CLABE, leia notas CFDI e veja os feriados.",
    ),
    en: copy(
      "Tools for Mexico: aguinaldo, finiquito, RFC, CURP",
      "Work out your aguinaldo, vacation, finiquito and net pay, check an RFC, CURP or CLABE, read CFDI invoices and see the holidays.",
    ),
  },
  CO: {
    es: copy(
      "Herramientas para Colombia: liquidación y NIT",
      "Calcula tu liquidación y tu salario neto, valida un NIT, lee facturas electrónicas de la DIAN y mira los festivos y los días hábiles.",
    ),
    pt: copy(
      "Ferramentas para a Colômbia: liquidación e NIT",
      "Calcule a liquidación e o salário líquido, valide um NIT, leia notas eletrônicas da DIAN e veja os feriados e os dias úteis.",
    ),
    en: copy(
      "Tools for Colombia: final pay, net salary, NIT",
      "Work out your final pay and net salary, check a NIT, read DIAN e-invoices and see the holidays and business days.",
    ),
  },
  AR: {
    es: copy(
      "Herramientas para Argentina: aguinaldo y CUIT",
      "Calcula tu aguinaldo, vacaciones, despido y sueldo neto, valida CUIT y CBU y mira los feriados y los días hábiles.",
    ),
    pt: copy(
      "Ferramentas para a Argentina: aguinaldo e CUIT",
      "Calcule aguinaldo, férias, demissão e salário líquido, valide CUIT e CBU e veja os feriados e os dias úteis.",
    ),
    en: copy(
      "Tools for Argentina: aguinaldo, severance, CUIT",
      "Work out your aguinaldo, vacation, severance and net pay, check a CUIT or CBU and see the holidays and business days.",
    ),
  },
  CL: {
    es: copy(
      "Herramientas para Chile: finiquito, sueldo y RUT",
      "Calcula tu finiquito y tu sueldo líquido, valida un RUT, lee boletas y facturas XML del SII y mira los feriados.",
    ),
    pt: copy(
      "Ferramentas para o Chile: finiquito, salário e RUT",
      "Calcule o finiquito e o salário líquido, valide um RUT, leia boletas e notas XML do SII e veja os feriados.",
    ),
    en: copy(
      "Tools for Chile: finiquito, net pay and RUT",
      "Work out your finiquito and net pay, check a RUT, read SII XML invoices and see the holidays.",
    ),
  },
  EC: {
    es: copy(
      "Herramientas para Ecuador: décimos y liquidación",
      "Calcula tus décimos, tu liquidación y tu sueldo neto, valida cédula y RUC, lee facturas XML del SRI y mira los feriados.",
    ),
    pt: copy(
      "Ferramentas para o Equador: décimos e liquidação",
      "Calcule os décimos, a liquidação e o salário líquido, valide cédula e RUC, leia notas XML do SRI e veja os feriados.",
    ),
    en: copy(
      "Tools for Ecuador: décimos, final pay and RUC",
      "Work out your décimos, final pay and net salary, check a cédula or RUC, read SRI XML invoices and see the holidays.",
    ),
  },
  BR: {
    es: copy(
      "Herramientas para Brasil: 13.º, rescisión y CPF",
      "Calcula el 13.º, las vacaciones, la rescisión y el sueldo neto, valida CPF y CNPJ, lee notas fiscales XML y mira los feriados.",
    ),
    pt: copy(
      "Ferramentas para o Brasil: 13º, rescisão e CPF",
      "Calcule 13º, férias, rescisão e salário líquido, valide CPF e CNPJ, leia NF-e em XML e veja os feriados.",
    ),
    en: copy(
      "Tools for Brazil: 13th salary, termination, CPF",
      "Work out the 13th salary, vacation, termination pay and net salary, check a CPF or CNPJ, read NF-e XML invoices and see the holidays.",
    ),
  },
  UY: {
    es: copy(
      "Herramientas para Uruguay: aguinaldo y despido",
      "Calcula tu aguinaldo, licencia y salario vacacional, despido y sueldo líquido, valida una cédula y mira los feriados.",
    ),
    pt: copy(
      "Ferramentas para o Uruguai: aguinaldo e demissão",
      "Calcule aguinaldo, férias e salário de férias, demissão e salário líquido, valide uma cédula e veja os feriados.",
    ),
    en: copy(
      "Tools for Uruguay: aguinaldo, leave and severance",
      "Work out your aguinaldo, leave and vacation pay, severance and net pay, check a cédula and see the holidays.",
    ),
  },
};
