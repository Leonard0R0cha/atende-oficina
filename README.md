# Atende Oficina

Assistente de WhatsApp para oficinas mecânicas. O cliente pergunta se o carro ficou pronto, quanto custa um serviço ou pede um horário, e o assistente responde consultando as ordens de serviço e a agenda da oficina. Quando o assunto foge do script (reclamação, aprovação de orçamento, desconto) ou o próprio cliente pede, a conversa passa para um atendente, que responde pelo painel.

**Demo:** [PREENCHER: link da demo publicada]

![Demonstração: o cliente conversa pelo simulador de WhatsApp e o painel da oficina atualiza ao vivo](docs/demo.gif)

A tela da demo mostra os dois lados ao mesmo tempo. À esquerda, o celular do cliente (escolha um dos clientes fictícios ou "Cliente novo"). No meio, o painel do atendente. À direita, as ordens de serviço e os agendamentos que o assistente consulta e cria.

## Por que fiz

Desenvolvo e mantenho um SaaS de gestão para oficinas mecânicas, em produção com clientes pagantes. A pergunta que mais chega no WhatsApp dessas oficinas é "meu carro já ficou pronto?". O dado para responder já está no sistema, mas alguém precisa parar o serviço para procurar. O código do SaaS é fechado, então montei este projeto aberto em cima do mesmo problema.

## O que tem aqui

- **IA com ferramentas.** O modelo (Claude, da Anthropic) não recebe o banco inteiro no prompt. Ele chama ferramentas tipadas: `consultar_ordens_de_servico`, `listar_servicos`, `horarios_disponiveis`, `agendar_servico` e `transferir_para_atendente`. O telefone do cliente vem da conversa, nunca do modelo, então um cliente não consegue ver a OS de outro.
- **Fila entre o webhook e a IA.** O webhook grava a mensagem, enfileira e responde `202` em milissegundos. Um worker gera a resposta. Em produção a fila é BullMQ sobre Redis, com retry e backoff exponencial. Se o cliente manda três mensagens seguidas, o assistente responde uma vez só, já vendo as três.
- **Atendente no meio.** O painel mostra as conversas em tempo real (Server-Sent Events). O atendente pode assumir uma conversa e devolvê-la ao assistente depois. Se ele responde direto, o assistente sai da conversa sozinho.
- **Falha sem silêncio.** Se a API da IA cai ou o modelo recusa a pergunta, o cliente recebe um aviso e a conversa vai para um humano, com o motivo registrado.
- **Multi-tenant.** Toda consulta filtra pela oficina. Há teste garantindo que uma oficina não lê conversa de outra.
- **Roda sem chave de API.** Sem `ANTHROPIC_API_KEY`, entra um assistente simulado, que entende algumas intenções por palavra-chave e faz o agendamento por menus numerados. Ele usa as mesmas ferramentas da IA, então a demo e os testes passam pelas mesmas regras de negócio.

## Arquitetura

```mermaid
flowchart LR
    C[Cliente no WhatsApp<br/>ou simulador] -->|POST /api/whatsapp/:oficina/mensagens| W[Webhook]
    W -->|grava| DB[(PostgreSQL)]
    W -->|enfileira| Q[[Fila<br/>BullMQ / Redis]]
    Q --> A[Worker de atendimento]
    A -->|histórico| DB
    A -->|tool use| IA[Claude API]
    IA -->|chama ferramentas| F[Ferramentas:<br/>OS, catálogo,<br/>agenda, transferir]
    F --> DB
    A -->|resposta| DB
    DB -. eventos .-> SSE[SSE]
    SSE --> P[Painel do atendente]
    SSE --> C
```

| Camada | Escolha |
|---|---|
| API | NestJS 12, TypeScript estrito, validação com Zod |
| Banco | PostgreSQL com Drizzle ORM e migrações SQL versionadas |
| Fila | BullMQ + Redis (com fila em memória para dev e testes) |
| IA | SDK oficial `@anthropic-ai/sdk`, Tool Runner com ferramentas em Zod |
| Front | React 19, Vite, TanStack Query, Tailwind CSS 4 |
| Tempo real | Server-Sent Events alimentando o cache do TanStack Query |
| Logs | pino com JSON estruturado (modelo, ferramentas usadas e tokens de cada resposta) |
| Testes | Jest + Supertest (API), Vitest + Testing Library (front), Playwright (ponta a ponta) |
| Entrega | Docker multi-stage, Docker Compose, GitHub Actions |

### Decisões que valem explicar

**Postgres embutido nos testes.** Com `DATABASE_URL` a API usa Postgres de verdade. Sem ele, usa [PGlite](https://pglite.dev), que é o próprio Postgres compilado para WebAssembly rodando dentro do processo. Os testes rodam as migrações reais, com `unique`, `distinct on` e transações de verdade, sem precisar de Docker e sem mock de banco. A CI roda de novo contra Postgres e Redis em containers.

**Conflito de horário no banco.** O agendamento tem um índice único em `(oficina_id, inicio)`. Se dois clientes pedem o mesmo horário ao mesmo tempo, o segundo insert falha com `23505` e o assistente oferece outro horário. Checar disponibilidade só no código deixaria passar a corrida.

**Fuso fixo.** O Brasil não tem horário de verão desde 2019, então São Paulo é sempre UTC-3 e os horários da agenda são montados sem biblioteca de datas. A exibição usa `Intl` com `America/Sao_Paulo`. Há teste para o caso das 22h30 de um dia, que em UTC já é o dia seguinte.

**Mesmo serviço para API e site.** Em produção a API também entrega o front compilado. É um container só para publicar, sem CORS para configurar.

## Rodando

Precisa de Node.js 22 ou mais novo.

```bash
npm install
npm run dev
```

Abra http://localhost:5173. A API sobe em http://localhost:3000 com banco em memória, fila em memória e o assistente simulado. Os dados de demonstração são criados na inicialização.

Para usar a IA de verdade, defina a chave antes de subir:

```bash
export ANTHROPIC_API_KEY=sk-ant-...
npm run dev
```

Stack completa com Postgres e Redis:

```bash
ANTHROPIC_API_KEY=sk-ant-... docker compose up --build
# http://localhost:3000
```

As variáveis aceitas estão em [.env.example](.env.example).

### Testes

```bash
npm test            # API (Jest) e front (Vitest)
npm run lint
npm run typecheck
npm run build && npm run e2e -w web   # Playwright, sobe a API compilada servindo o front
```

A CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) roda quatro jobs: lint, tipos e testes; a API contra Postgres e Redis reais, mandando uma mensagem e esperando o worker do BullMQ responder; o Playwright; e o build da imagem Docker, que precisa subir e responder.

## Endpoints

| Método | Rota | Para quê |
|---|---|---|
| `POST` | `/api/whatsapp/:oficina/mensagens` | Mensagem do cliente chegando (`telefone`, `texto`, `nome?`) |
| `GET` | `/api/oficinas/:oficina/conversas` | Conversas com a última mensagem |
| `GET` | `/api/oficinas/:oficina/conversas/:id/mensagens` | Histórico |
| `POST` | `/api/oficinas/:oficina/conversas/:id/assumir` | Atendente assume |
| `POST` | `/api/oficinas/:oficina/conversas/:id/devolver` | Volta para o assistente |
| `POST` | `/api/oficinas/:oficina/conversas/:id/mensagens` | Atendente responde |
| `GET` | `/api/oficinas/:oficina/ordens` | Ordens de serviço |
| `GET` | `/api/oficinas/:oficina/agendamentos` | Próximos agendamentos |
| `GET` | `/api/oficinas/:oficina/eventos` | Eventos em tempo real (SSE) |
| `GET` | `/api/saude` | Health check: banco, fila e assistente em uso |

## Estrutura

```
apps/
  api/
    src/
      assistente/   Claude, assistente simulado, ferramentas e o worker de atendimento
      conversas/    conversas, mensagens e eventos em tempo real
      oficina/      ordens de serviço, catálogo, agenda e regras de horário
      fila/         fila em memória e BullMQ
      db/           schema Drizzle, conexão (Postgres ou PGlite) e dados de demo
      http/         controllers
    drizzle/        migrações SQL
    test/           testes e2e da API
  web/
    src/components/ simulador de WhatsApp, painel e resumo da oficina
    e2e/            teste Playwright
```

## O que falta para produção

- Adaptador para um provedor real de WhatsApp (Meta Cloud API ou Z-API), com verificação de assinatura do webhook. Hoje a entrada aceita o formato mínimo `telefone` + `texto`.
- Login no painel. Ele está aberto porque é demonstração.
- Com mais de uma instância da API, os eventos em tempo real precisam passar por Redis Pub/Sub. Hoje ficam na memória do processo.
- Rate limit no webhook.

## Autor

Leonardo Rocha, desenvolvedor full stack. [LinkedIn](https://www.linkedin.com/in/leonardor0cha/)
