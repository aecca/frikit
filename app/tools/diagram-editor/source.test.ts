import { render } from "pele";
import { describe, expect, it } from "vitest";
import { diagramIn, isSql, sqlToMermaid, textOf } from "./source";

function parses(code: string) {
  expect(render(code, { responsive: false }).type).toBe("er");
}

describe("finding the diagram", () => {
  it("takes the first mermaid block out of Markdown and remembers where it starts", () => {
    const text = "Aquí tienes el diagrama:\n\n```mermaid\nflowchart LR\n  A --> B\n```\n\nOtro texto";
    expect(diagramIn(text)).toEqual({ code: "flowchart LR\n  A --> B", offset: 3 });
    expect(diagramIn("flowchart LR\n  A --> B")).toEqual({ code: "flowchart LR\n  A --> B", offset: 0 });
  });

  it("tells SQL apart from Mermaid", () => {
    expect(isSql("-- tablas\nCREATE TABLE a (id int);")).toBe(true);
    expect(isSql("SET NAMES utf8;\nCREATE TABLE `a` (`id` int);")).toBe(true);
    expect(isSql("erDiagram\n  a ||--o{ b : tiene")).toBe(false);
    expect(isSql("CREATE INDEX a ON b (c);")).toBe(false);
    expect(isSql("CREATE TABLE a (id int);")).toBe(isSql("CREATE TABLE a (id int);"));
  });
});

describe("opening files", () => {
  it("reads UTF-8, UTF-16 and old Windows files and turns away binaries", () => {
    expect(textOf(new TextEncoder().encode("flowchart LR\n  A[Acción] --> B"))).toBe("flowchart LR\n  A[Acción] --> B");
    const utf16 = new Uint8Array([0xff, 0xfe, ...[..."pie\n"].flatMap((letter) => [letter.charCodeAt(0), 0])]);
    expect(textOf(utf16)).toBe("pie\n");
    const windows = new Uint8Array([...new TextEncoder().encode("-- Descripci"), 0xf3, 0x6e]);
    expect(textOf(windows)).toBe("-- Descripción");
    expect(textOf(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d]))).toBeNull();
    expect(textOf(new Uint8Array([0x66, 0x6c, 0x6f, 0x77, 0, 0x01]))).toBeNull();
  });
});

describe("drawing tables from SQL", () => {
  it("turns CREATE TABLE into entities with keys and the right relationships", () => {
    const sql = `CREATE TABLE clientes (
  id INTEGER PRIMARY KEY,
  nombre TEXT NOT NULL,
  correo TEXT UNIQUE
);

CREATE TABLE pedidos (
  id INTEGER PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  fecha DATE NOT NULL,
  total NUMERIC(10, 2)
);

CREATE TABLE detalle_pedido (
  pedido_id INTEGER REFERENCES pedidos(id),
  producto TEXT NOT NULL,
  cantidad INTEGER NOT NULL,
  PRIMARY KEY (pedido_id, producto)
);`;
    const result = sqlToMermaid(sql);
    expect(result).toMatchObject({ tables: 3, relations: 2 });
    expect(result?.code).toContain("        TEXT correo UK");
    expect(result?.code).toContain("        NUMERIC(10,2) total");
    expect(result?.code).toContain("        INTEGER pedido_id PK, FK");
    expect(result?.code).toContain('    clientes ||..o{ pedidos : "cliente_id"');
    expect(result?.code).toContain('    pedidos ||--o{ detalle_pedido : "pedido_id"');
    parses(result?.code ?? "");
  });

  it("reads MySQL dumps with backticks, index lines and named constraints", () => {
    const sql = `-- MySQL dump
/*!40101 SET NAMES utf8 */;
CREATE TABLE \`usuarios\` (
  \`id\` int unsigned NOT NULL AUTO_INCREMENT,
  \`key\` varchar(40) DEFAULT NULL,
  \`correo\` varchar(255) CHARACTER SET utf8mb4 NOT NULL,
  PRIMARY KEY (\`id\`),
  UNIQUE KEY \`correo_unico\` (\`correo\`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
CREATE TABLE \`perfiles\` (
  \`usuario_id\` int unsigned NOT NULL,
  \`bio\` text,
  KEY \`idx_usuario\` (\`usuario_id\`),
  CONSTRAINT \`fk_perfil\` FOREIGN KEY (\`usuario_id\`) REFERENCES \`usuarios\` (\`id\`) ON DELETE CASCADE,
  UNIQUE KEY (\`usuario_id\`)
) ENGINE=InnoDB;`;
    const result = sqlToMermaid(sql);
    expect(result).toMatchObject({ tables: 2, relations: 1 });
    expect(result?.code).toContain("        int_unsigned id PK");
    expect(result?.code).toContain("        varchar(40) key");
    expect(result?.code).toContain("        varchar(255) correo UK");
    expect(result?.code).toContain('    usuarios ||..o| perfiles : "usuario_id"');
    parses(result?.code ?? "");
  });

  it("reads Postgres dumps with schemas and keys added later", () => {
    const sql = `CREATE TABLE public.pedidos (
    id bigint NOT NULL,
    cliente_id bigint,
    creado timestamp with time zone DEFAULT now(),
    nota character varying(500)
);
CREATE TABLE public.clientes (id bigint NOT NULL, "nombre completo" text);
ALTER TABLE ONLY public.pedidos ADD CONSTRAINT pedidos_pkey PRIMARY KEY (id);
ALTER TABLE ONLY public.pedidos
    ADD CONSTRAINT pedidos_cliente_fkey FOREIGN KEY (cliente_id) REFERENCES public.clientes(id);
ALTER TABLE public.pedidos OWNER TO postgres;`;
    const result = sqlToMermaid(sql);
    expect(result).toMatchObject({ tables: 2, relations: 1 });
    expect(result?.code).toContain("        bigint id PK");
    expect(result?.code).toContain("        timestamptz creado");
    expect(result?.code).toContain("        varchar(500) nota");
    expect(result?.code).toContain('        text nombre_completo "nombre completo"');
    expect(result?.code).toContain('    clientes |o..o{ pedidos : "cliente_id"');
    parses(result?.code ?? "");
  });

  it("reads SQL Server scripts with brackets and GO", () => {
    const sql = `CREATE TABLE [dbo].[Clientes] (
  [Id] INT IDENTITY(1,1) NOT NULL PRIMARY KEY,
  [Razón social] NVARCHAR(MAX) NOT NULL
)
GO
CREATE TABLE [dbo].[Facturas] (
  [Id] INT IDENTITY(1,1) NOT NULL,
  [ClienteId] INT NOT NULL,
  CONSTRAINT [PK_Facturas] PRIMARY KEY CLUSTERED ([Id]),
  CONSTRAINT [FK_Facturas_Clientes] FOREIGN KEY ([ClienteId]) REFERENCES [dbo].[Clientes] ([Id])
)
GO`;
    const result = sqlToMermaid(sql);
    expect(result).toMatchObject({ tables: 2, relations: 1 });
    expect(result?.code).toContain("        INT Id PK");
    expect(result?.code).toContain('        NVARCHAR(MAX) Razón_social "Razón social"');
    expect(result?.code).toContain('    Clientes ||..o{ Facturas : "ClienteId"');
    parses(result?.code ?? "");
  });

  it("quotes names Mermaid can't take as they are and ignores scripts without tables", () => {
    const result = sqlToMermaid('CREATE TABLE "año fiscal" ("2fa" boolean, nota);');
    expect(result?.code).toContain('    "año fiscal" {');
    expect(result?.code).toContain('        boolean _2fa "2fa"');
    expect(result?.code).toContain("        any nota");
    parses(result?.code ?? "");
    expect(sqlToMermaid("SELECT * FROM clientes;")).toBeNull();
  });
});
