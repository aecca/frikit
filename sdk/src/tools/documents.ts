import type { AgentTool } from "~/lib/agent";
import type { DocumentProblem } from "~/lib/documents";
import { agentTools as cbuTools } from "~/tools/cbu/agent";
import { agentTools as cedulaTools } from "~/tools/cedula-ec/agent";
import { agentTools as ciTools } from "~/tools/ci-uy/agent";
import { agentTools as clabeTools } from "~/tools/clabe/agent";
import { agentTools as cnpjTools } from "~/tools/cnpj/agent";
import { agentTools as cpfTools } from "~/tools/cpf/agent";
import { agentTools as cuitTools } from "~/tools/cuit/agent";
import { agentTools as curpTools } from "~/tools/curp/agent";
import { curpStates } from "~/tools/curp/logic";
import { agentTools as nitTools } from "~/tools/nit/agent";
import { agentTools as rfcTools } from "~/tools/rfc/agent";
import { agentTools as rucTools } from "~/tools/ruc/agent";
import { agentTools as rutTools } from "~/tools/rut/agent";
import type { JsonSchema, ToolSpec } from "../contract";
import { date, flag, list, object, text, whole } from "./schema";
import { fromWebTool, specFields } from "./web-tool";

const bank = object({ code: text, name: text });

function documentTool([web]: AgentTool[], tool: string, title: string, fields: Record<string, JsonSchema>, problems: readonly DocumentProblem[]): ToolSpec {
  const result = object({ number: text, valid: flag, ...fields, problem: { enum: problems } }, [...Object.keys(fields), "problem"]);
  const output = object({ validCount: whole, invalidCount: whole, results: list(result) });
  return fromWebTool(web, specFields(tool, title, output, { timeoutMs: 10_000, maxItems: 5000 }));
}

export const documentTools = [
  documentTool(rucTools(), "ruc", "Check Peru RUC numbers", { ruc: text, kind: { enum: ["company", "person", "other"] }, dni: text }, [
    "characters",
    "length",
    "prefix",
    "checkDigit",
  ]),
  documentTool(rfcTools(), "rfc", "Check Mexico RFC numbers", { rfc: text, kind: { enum: ["person", "company", "general", "foreign"] }, date }, [
    "characters",
    "length",
    "format",
    "date",
    "checkDigit",
  ]),
  documentTool(
    curpTools(),
    "curp",
    "Check Mexico CURP numbers",
    { curp: text, sex: { enum: ["H", "M", "X"] }, birth: date, state: { enum: curpStates }, stateName: text },
    ["characters", "length", "format", "date", "checkDigit"],
  ),
  documentTool(
    clabeTools(),
    "clabe",
    "Check Mexico CLABE numbers",
    { formatted: text, bank, plaza: object({ code: text, city: text, state: text }, ["city", "state"]) },
    ["characters", "length", "prefix", "checkDigit"],
  ),
  documentTool(cuitTools(), "cuit", "Check Argentina CUIT and CUIL numbers", { formatted: text, kind: { enum: ["person", "entity"] } }, [
    "characters",
    "length",
    "prefix",
    "checkDigit",
  ]),
  documentTool(
    cbuTools(),
    "cbu",
    "Check Argentina CBU and CVU numbers",
    { formatted: text, kind: { enum: ["cbu", "cvu"] }, bank, branch: text, provider: text },
    ["characters", "length", "repeated", "prefix", "checkDigit"],
  ),
  documentTool(rutTools(), "rut", "Check Chile RUT and RUN numbers", { formatted: text }, ["characters", "format", "length", "checkDigit"]),
  documentTool(nitTools(), "nit", "Check Colombia NIT numbers", { formatted: text, calculated: flag }, ["characters", "format", "length", "checkDigit"]),
  documentTool(cpfTools(), "cpf", "Check Brazil CPF numbers", { formatted: text, states: list(text) }, ["characters", "length", "repeated", "checkDigit"]),
  documentTool(cnpjTools(), "cnpj", "Check Brazil CNPJ numbers", { formatted: text, order: text, headOffice: flag }, [
    "characters",
    "length",
    "format",
    "repeated",
    "checkDigit",
  ]),
  documentTool(
    cedulaTools(),
    "cedula-ec",
    "Check Ecuador cédula and RUC numbers",
    { formatted: text, kind: { enum: ["cedula", "person", "company", "public", "finalConsumer"] }, province: text },
    ["characters", "length", "prefix", "format", "checkDigit"],
  ),
  documentTool(ciTools(), "ci-uy", "Check Uruguay ID numbers", { formatted: text }, ["characters", "length", "format", "checkDigit"]),
];
