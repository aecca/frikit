import type { Localized } from "~/lib/paths";

export const templateIds = [
  "flowchart",
  "org",
  "sequence",
  "class",
  "usecase",
  "er",
  "sql",
  "state",
  "gantt",
  "mindmap",
  "timeline",
  "ishikawa",
  "venn",
  "pie",
  "xychart",
  "quadrant",
  "journey",
  "git",
  "kanban",
  "architecture",
  "sankey",
] as const;

export type TemplateId = (typeof templateIds)[number];

export const starters: readonly TemplateId[] = ["flowchart", "org", "sequence", "class", "er", "gantt", "mindmap", "ishikawa"];

export function isTemplateId(value: unknown): value is TemplateId {
  return templateIds.some((id) => id === value);
}

export const templates: Record<TemplateId, Localized<string>> = {
  flowchart: {
    es: `flowchart TD
    A([Llega un pedido]) --> B{¿Hay stock?}
    B -->|Sí| C[Cobrar al cliente]
    B -->|No| D[Avisar al cliente]
    C --> E[Preparar el paquete]
    E --> F([Enviar])
    D --> G([Ofrecer otro producto])`,
    pt: `flowchart TD
    A([Chega um pedido]) --> B{Tem estoque?}
    B -->|Sim| C[Cobrar o cliente]
    B -->|Não| D[Avisar o cliente]
    C --> E[Preparar o pacote]
    E --> F([Enviar])
    D --> G([Oferecer outro produto])`,
    en: `flowchart TD
    A([New order]) --> B{In stock?}
    B -->|Yes| C[Charge the customer]
    B -->|No| D[Tell the customer]
    C --> E[Pack the order]
    E --> F([Ship it])
    D --> G([Suggest another product])`,
  },
  org: {
    es: `flowchart TD
    G[Gerencia general] --> V[Ventas]
    G --> O[Operaciones]
    G --> F[Finanzas]
    V --> V1[Tienda física]
    V --> V2[Tienda en línea]
    O --> O1[Almacén]
    O --> O2[Despacho]
    F --> F1[Contabilidad]`,
    pt: `flowchart TD
    G[Diretoria geral] --> V[Vendas]
    G --> O[Operações]
    G --> F[Finanças]
    V --> V1[Loja física]
    V --> V2[Loja online]
    O --> O1[Estoque]
    O --> O2[Expedição]
    F --> F1[Contabilidade]`,
    en: `flowchart TD
    G[General management] --> V[Sales]
    G --> O[Operations]
    G --> F[Finance]
    V --> V1[Store]
    V --> V2[Online store]
    O --> O1[Warehouse]
    O --> O2[Shipping]
    F --> F1[Accounting]`,
  },
  sequence: {
    es: `sequenceDiagram
    actor Cliente
    participant Tienda
    participant Banco
    Cliente->>Tienda: Paga con tarjeta
    Tienda->>Banco: Pide autorización
    Banco-->>Tienda: Aprobado
    Tienda-->>Cliente: Envía el comprobante`,
    pt: `sequenceDiagram
    actor Cliente
    participant Loja
    participant Banco
    Cliente->>Loja: Paga com cartão
    Loja->>Banco: Pede autorização
    Banco-->>Loja: Aprovado
    Loja-->>Cliente: Envia o comprovante`,
    en: `sequenceDiagram
    actor Customer
    participant Store
    participant Bank
    Customer->>Store: Pays by card
    Store->>Bank: Asks for authorization
    Bank-->>Store: Approved
    Store-->>Customer: Sends the receipt`,
  },
  class: {
    es: `classDiagram
    class Cliente {
        +String nombre
        +String correo
        +comprar(producto)
    }
    class Pedido {
        +Date fecha
        +Decimal total
        +pagar()
    }
    class Producto {
        +String nombre
        +Decimal precio
    }
    Cliente "1" --> "*" Pedido : hace
    Pedido "*" --> "*" Producto : incluye`,
    pt: `classDiagram
    class Cliente {
        +String nome
        +String email
        +comprar(produto)
    }
    class Pedido {
        +Date data
        +Decimal total
        +pagar()
    }
    class Produto {
        +String nome
        +Decimal preço
    }
    Cliente "1" --> "*" Pedido : faz
    Pedido "*" --> "*" Produto : inclui`,
    en: `classDiagram
    class Customer {
        +String name
        +String email
        +buy(product)
    }
    class Order {
        +Date date
        +Decimal total
        +pay()
    }
    class Product {
        +String name
        +Decimal price
    }
    Customer "1" --> "*" Order : places
    Order "*" --> "*" Product : includes`,
  },
  usecase: {
    es: `usecase-beta
direction LR
actor Cliente
actor Vendedor
systemBoundary "Tienda en línea"
  Buscar("Buscar productos")
  Comprar("Comprar")
  Pagar("Pagar")
  Despachar("Despachar el pedido")
end
Cliente --> Buscar
Cliente --> Comprar
Vendedor --> Despachar
Comprar ..> : include Pagar`,
    pt: `usecase-beta
direction LR
actor Cliente
actor Vendedor
systemBoundary "Loja online"
  Buscar("Buscar produtos")
  Comprar("Comprar")
  Pagar("Pagar")
  Despachar("Despachar o pedido")
end
Cliente --> Buscar
Cliente --> Comprar
Vendedor --> Despachar
Comprar ..> : include Pagar`,
    en: `usecase-beta
direction LR
actor Customer
actor Seller
systemBoundary "Online store"
  Search("Search products")
  Buy("Buy")
  Pay("Pay")
  Ship("Ship the order")
end
Customer --> Search
Customer --> Buy
Seller --> Ship
Buy ..> : include Pay`,
  },
  er: {
    es: `erDiagram
    CLIENTE ||--o{ PEDIDO : hace
    PEDIDO ||--|{ DETALLE : contiene
    PRODUCTO ||--o{ DETALLE : aparece
    CLIENTE {
        int id PK
        string nombre
        string correo UK
    }
    PEDIDO {
        int id PK
        int cliente_id FK
        date fecha
        decimal total
    }
    DETALLE {
        int pedido_id PK, FK
        int producto_id PK, FK
        int cantidad
    }
    PRODUCTO {
        int id PK
        string nombre
        decimal precio
    }`,
    pt: `erDiagram
    CLIENTE ||--o{ PEDIDO : faz
    PEDIDO ||--|{ ITEM : contém
    PRODUTO ||--o{ ITEM : compõe
    CLIENTE {
        int id PK
        string nome
        string email UK
    }
    PEDIDO {
        int id PK
        int cliente_id FK
        date data
        decimal total
    }
    ITEM {
        int pedido_id PK, FK
        int produto_id PK, FK
        int quantidade
    }
    PRODUTO {
        int id PK
        string nome
        decimal preço
    }`,
    en: `erDiagram
    CUSTOMER ||--o{ ORDER : places
    ORDER ||--|{ LINE_ITEM : contains
    PRODUCT ||--o{ LINE_ITEM : appears
    CUSTOMER {
        int id PK
        string name
        string email UK
    }
    ORDER {
        int id PK
        int customer_id FK
        date date
        decimal total
    }
    LINE_ITEM {
        int order_id PK, FK
        int product_id PK, FK
        int quantity
    }
    PRODUCT {
        int id PK
        string name
        decimal price
    }`,
  },
  sql: {
    es: `CREATE TABLE clientes (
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
);`,
    pt: `CREATE TABLE clientes (
  id INTEGER PRIMARY KEY,
  nome TEXT NOT NULL,
  email TEXT UNIQUE
);

CREATE TABLE pedidos (
  id INTEGER PRIMARY KEY,
  cliente_id INTEGER NOT NULL REFERENCES clientes(id),
  data DATE NOT NULL,
  total NUMERIC(10, 2)
);

CREATE TABLE itens_pedido (
  pedido_id INTEGER REFERENCES pedidos(id),
  produto TEXT NOT NULL,
  quantidade INTEGER NOT NULL,
  PRIMARY KEY (pedido_id, produto)
);`,
    en: `CREATE TABLE customers (
  id INTEGER PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT UNIQUE
);

CREATE TABLE orders (
  id INTEGER PRIMARY KEY,
  customer_id INTEGER NOT NULL REFERENCES customers(id),
  placed_on DATE NOT NULL,
  total NUMERIC(10, 2)
);

CREATE TABLE order_items (
  order_id INTEGER REFERENCES orders(id),
  product TEXT NOT NULL,
  quantity INTEGER NOT NULL,
  PRIMARY KEY (order_id, product)
);`,
  },
  state: {
    es: `stateDiagram-v2
    [*] --> Pendiente
    Pendiente --> Pagado: Pago aprobado
    Pendiente --> Cancelado: Pago rechazado
    Pagado --> Enviado
    Enviado --> Entregado
    Entregado --> [*]
    Cancelado --> [*]`,
    pt: `stateDiagram-v2
    [*] --> Pendente
    Pendente --> Pago: Pagamento aprovado
    Pendente --> Cancelado: Pagamento recusado
    Pago --> Enviado
    Enviado --> Entregue
    Entregue --> [*]
    Cancelado --> [*]`,
    en: `stateDiagram-v2
    [*] --> Pending
    Pending --> Paid: Payment approved
    Pending --> Cancelled: Payment declined
    Paid --> Shipped
    Shipped --> Delivered
    Delivered --> [*]
    Cancelled --> [*]`,
  },
  gantt: {
    es: `gantt
    title Lanzamiento de la tienda
    dateFormat YYYY-MM-DD
    section Preparación
        Fotos de productos :a1, 2027-03-01, 7d
        Textos y precios :a2, after a1, 5d
    section Tienda
        Diseño :b1, 2027-03-03, 10d
        Pagos y envíos :b2, after b1, 4d
    section Lanzamiento
        Pruebas :c1, after b2, 3d
        Abrir al público :milestone, after c1, 0d`,
    pt: `gantt
    title Lançamento da loja
    dateFormat YYYY-MM-DD
    section Preparação
        Fotos dos produtos :a1, 2027-03-01, 7d
        Textos e preços :a2, after a1, 5d
    section Loja
        Design :b1, 2027-03-03, 10d
        Pagamentos e entregas :b2, after b1, 4d
    section Lançamento
        Testes :c1, after b2, 3d
        Abrir ao público :milestone, after c1, 0d`,
    en: `gantt
    title Store launch
    dateFormat YYYY-MM-DD
    section Preparation
        Product photos :a1, 2027-03-01, 7d
        Copy and prices :a2, after a1, 5d
    section Store
        Design :b1, 2027-03-03, 10d
        Payments and shipping :b2, after b1, 4d
    section Launch
        Testing :c1, after b2, 3d
        Open to the public :milestone, after c1, 0d`,
  },
  mindmap: {
    es: `mindmap
  root((Mi negocio))
    Clientes
      Redes sociales
      Recomendaciones
    Productos
      Precios
      Proveedores
    Ventas
      Tienda física
      Tienda en línea`,
    pt: `mindmap
  root((Meu negócio))
    Clientes
      Redes sociais
      Indicações
    Produtos
      Preços
      Fornecedores
    Vendas
      Loja física
      Loja online`,
    en: `mindmap
  root((My business))
    Customers
      Social media
      Referrals
    Products
      Prices
      Suppliers
    Sales
      Store
      Online store`,
  },
  timeline: {
    es: `timeline
    title Historia de la empresa
    2019 : Abrimos la primera tienda
    2021 : Empezamos a vender en línea
    2023 : Segunda tienda
         : Envíos a todo el país
    2025 : Primera exportación`,
    pt: `timeline
    title História da empresa
    2019 : Abrimos a primeira loja
    2021 : Começamos a vender online
    2023 : Segunda loja
         : Entregas para todo o país
    2025 : Primeira exportação`,
    en: `timeline
    title Company history
    2019 : First store opens
    2021 : Online sales start
    2023 : Second store
         : Nationwide shipping
    2025 : First export`,
  },
  ishikawa: {
    es: `ishikawa-beta
    Entregas tardías
    Personas
        Falta de personal
        Poca capacitación
    Procesos
        Pedidos en papel
        Sin control de stock
    Proveedores
        Llegan tarde
    Transporte
        Rutas largas
        Pocos vehículos`,
    pt: `ishikawa-beta
    Entregas atrasadas
    Pessoas
        Falta de pessoal
        Pouco treinamento
    Processos
        Pedidos em papel
        Sem controle de estoque
    Fornecedores
        Chegam atrasados
    Transporte
        Rotas longas
        Poucos veículos`,
    en: `ishikawa-beta
    Late deliveries
    People
        Understaffed
        Little training
    Process
        Paper orders
        No stock control
    Suppliers
        Arrive late
    Transport
        Long routes
        Few vehicles`,
  },
  venn: {
    es: `venn-beta
  title Qué hace bueno a un producto
  set Util["Útil"]
  set Posible
  set Rentable
  union Util,Posible["Se puede hacer"]
  union Posible,Rentable["Se sostiene"]
  union Util,Rentable["Se vende"]
  union Util,Posible,Rentable["Lanzarlo"]`,
    pt: `venn-beta
  title O que torna um produto bom
  set Util["Útil"]
  set Viavel["Viável"]
  set Rentavel["Rentável"]
  union Util,Viavel["Dá para fazer"]
  union Viavel,Rentavel["Se sustenta"]
  union Util,Rentavel["Vende"]
  union Util,Viavel,Rentavel["Lançar"]`,
    en: `venn-beta
  title What makes a good product
  set Useful
  set Feasible
  set Profitable
  union Useful,Feasible["Buildable"]
  union Feasible,Profitable["Sustainable"]
  union Useful,Profitable["Sells"]
  union Useful,Feasible,Profitable["Launch it"]`,
  },
  pie: {
    es: `pie title Ventas por canal
    "Tienda física" : 45
    "Tienda en línea" : 35
    "Redes sociales" : 20`,
    pt: `pie title Vendas por canal
    "Loja física" : 45
    "Loja online" : 35
    "Redes sociais" : 20`,
    en: `pie title Sales by channel
    "Store" : 45
    "Online store" : 35
    "Social media" : 20`,
  },
  xychart: {
    es: `xychart-beta
    title "Ventas del primer semestre"
    x-axis [ene, feb, mar, abr, may, jun]
    y-axis "Ventas (miles)" 0 --> 60
    bar [22, 28, 31, 35, 42, 50]
    line [22, 28, 31, 35, 42, 50]`,
    pt: `xychart-beta
    title "Vendas do primeiro semestre"
    x-axis [jan, fev, mar, abr, mai, jun]
    y-axis "Vendas (mil)" 0 --> 60
    bar [22, 28, 31, 35, 42, 50]
    line [22, 28, 31, 35, 42, 50]`,
    en: `xychart-beta
    title "First-half sales"
    x-axis [Jan, Feb, Mar, Apr, May, Jun]
    y-axis "Sales (thousands)" 0 --> 60
    bar [22, 28, 31, 35, 42, 50]
    line [22, 28, 31, 35, 42, 50]`,
  },
  quadrant: {
    es: `quadrantChart
    title Prioridad de tareas
    x-axis Poco urgente --> Muy urgente
    y-axis Poco importante --> Muy importante
    quadrant-1 Hacer ahora
    quadrant-2 Planificar
    quadrant-3 Dejar
    quadrant-4 Delegar
    Reclamos: [0.8, 0.85]
    Nuevo catálogo: [0.3, 0.75]
    Ordenar el correo: [0.2, 0.2]
    Llamar a proveedores: [0.75, 0.3]`,
    pt: `quadrantChart
    title Prioridade das tarefas
    x-axis Pouco urgente --> Muito urgente
    y-axis Pouco importante --> Muito importante
    quadrant-1 Fazer agora
    quadrant-2 Planejar
    quadrant-3 Deixar
    quadrant-4 Delegar
    Reclamações: [0.8, 0.85]
    Novo catálogo: [0.3, 0.75]
    Organizar o email: [0.2, 0.2]
    Ligar para fornecedores: [0.75, 0.3]`,
    en: `quadrantChart
    title Task priority
    x-axis Not urgent --> Urgent
    y-axis Not important --> Important
    quadrant-1 Do now
    quadrant-2 Plan
    quadrant-3 Drop
    quadrant-4 Delegate
    Complaints: [0.8, 0.85]
    New catalog: [0.3, 0.75]
    Tidy the inbox: [0.2, 0.2]
    Call suppliers: [0.75, 0.3]`,
  },
  journey: {
    es: `journey
    title Compra en la tienda en línea
    section Descubrir
      Ve un anuncio: 4: Cliente
      Entra a la tienda: 3: Cliente
    section Comprar
      Agrega al carrito: 4: Cliente
      Paga: 2: Cliente, Banco
    section Recibir
      Recibe el pedido: 5: Cliente, Repartidor`,
    pt: `journey
    title Compra na loja online
    section Descobrir
      Vê um anúncio: 4: Cliente
      Entra na loja: 3: Cliente
    section Comprar
      Adiciona ao carrinho: 4: Cliente
      Paga: 2: Cliente, Banco
    section Receber
      Recebe o pedido: 5: Cliente, Entregador`,
    en: `journey
    title Buying online
    section Discover
      Sees an ad: 4: Customer
      Visits the store: 3: Customer
    section Buy
      Adds to cart: 4: Customer
      Pays: 2: Customer, Bank
    section Receive
      Gets the order: 5: Customer, Courier`,
  },
  git: {
    es: `gitGraph
    commit id: "Inicio"
    branch nueva-funcion
    checkout nueva-funcion
    commit id: "Primer avance"
    commit id: "Pruebas"
    checkout main
    commit id: "Arreglo urgente"
    merge nueva-funcion
    commit id: "Versión 1.1"`,
    pt: `gitGraph
    commit id: "Início"
    branch nova-funcao
    checkout nova-funcao
    commit id: "Primeiro avanço"
    commit id: "Testes"
    checkout main
    commit id: "Correção urgente"
    merge nova-funcao
    commit id: "Versão 1.1"`,
    en: `gitGraph
    commit id: "Start"
    branch new-feature
    checkout new-feature
    commit id: "First pass"
    commit id: "Tests"
    checkout main
    commit id: "Hotfix"
    merge new-feature
    commit id: "Version 1.1"`,
  },
  kanban: {
    es: `kanban
  porHacer[Por hacer]
    t1[Fotos de la colección nueva]
    t2[Responder reseñas]
  enCurso[En curso]
    t3[Cambiar de empresa de envíos]
  hecho[Hecho]
    t4[Precios de temporada]`,
    pt: `kanban
  aFazer[A fazer]
    t1[Fotos da nova coleção]
    t2[Responder avaliações]
  emAndamento[Em andamento]
    t3[Trocar a transportadora]
  feito[Feito]
    t4[Preços da temporada]`,
    en: `kanban
  todo[To do]
    t1[New collection photos]
    t2[Reply to reviews]
  doing[In progress]
    t3[Switch shipping company]
  done[Done]
    t4[Seasonal prices]`,
  },
  architecture: {
    es: `architecture-beta
    group nube(cloud)[Nube]
    service web(internet)[Tienda web] in nube
    service api(server)[API] in nube
    service datos(database)[Base de datos] in nube
    service archivos(disk)[Archivos] in nube
    web:R --> L:api
    api:R --> L:datos
    api:B --> T:archivos`,
    pt: `architecture-beta
    group nuvem(cloud)[Nuvem]
    service web(internet)[Loja web] in nuvem
    service api(server)[API] in nuvem
    service dados(database)[Banco de dados] in nuvem
    service arquivos(disk)[Arquivos] in nuvem
    web:R --> L:api
    api:R --> L:dados
    api:B --> T:arquivos`,
    en: `architecture-beta
    group cloud(cloud)[Cloud]
    service web(internet)[Web store] in cloud
    service api(server)[API] in cloud
    service db(database)[Database] in cloud
    service files(disk)[Files] in cloud
    web:R --> L:api
    api:R --> L:db
    api:B --> T:files`,
  },
  sankey: {
    es: `sankey-beta
Ventas,Costos,60
Ventas,Ganancia,40
Costos,Mercadería,35
Costos,Sueldos,15
Costos,Envíos,10`,
    pt: `sankey-beta
Vendas,Custos,60
Vendas,Lucro,40
Custos,Mercadorias,35
Custos,Salários,15
Custos,Fretes,10`,
    en: `sankey-beta
Sales,Costs,60
Sales,Profit,40
Costs,Goods,35
Costs,Salaries,15
Costs,Shipping,10`,
  },
};
