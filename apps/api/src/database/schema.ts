import { relations } from 'drizzle-orm';
import {
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const criadoEm = () =>
  timestamp('criado_em', { withTimezone: true }).notNull().defaultNow();

// Cada oficina é um tenant. Toda tabela de negócio carrega oficina_id
// (direto ou via relação) e toda consulta filtra por ele.
export const oficinas = pgTable('oficinas', {
  id: uuid('id').primaryKey().defaultRandom(),
  slug: text('slug').notNull().unique(),
  nome: text('nome').notNull(),
  telefone: text('telefone').notNull(),
  endereco: text('endereco').notNull(),
  abreAs: integer('abre_as').notNull().default(8),
  fechaAs: integer('fecha_as').notNull().default(18),
  criadoEm: criadoEm(),
});

export const clientes = pgTable(
  'clientes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    oficinaId: uuid('oficina_id')
      .notNull()
      .references(() => oficinas.id, { onDelete: 'cascade' }),
    nome: text('nome').notNull(),
    telefone: text('telefone').notNull(),
    criadoEm: criadoEm(),
  },
  (t) => [uniqueIndex('clientes_oficina_telefone').on(t.oficinaId, t.telefone)],
);

export const veiculos = pgTable('veiculos', {
  id: uuid('id').primaryKey().defaultRandom(),
  clienteId: uuid('cliente_id')
    .notNull()
    .references(() => clientes.id, { onDelete: 'cascade' }),
  placa: text('placa').notNull(),
  modelo: text('modelo').notNull(),
  ano: integer('ano'),
});

export const servicos = pgTable('servicos', {
  id: uuid('id').primaryKey().defaultRandom(),
  oficinaId: uuid('oficina_id')
    .notNull()
    .references(() => oficinas.id, { onDelete: 'cascade' }),
  nome: text('nome').notNull(),
  descricao: text('descricao').notNull(),
  precoCentavos: integer('preco_centavos').notNull(),
  duracaoMin: integer('duracao_min').notNull(),
});

export const statusOrdem = pgEnum('status_ordem', [
  'aguardando_aprovacao',
  'em_andamento',
  'aguardando_peca',
  'pronto',
  'entregue',
]);

export const ordensServico = pgTable(
  'ordens_servico',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    oficinaId: uuid('oficina_id')
      .notNull()
      .references(() => oficinas.id, { onDelete: 'cascade' }),
    numero: integer('numero').notNull(),
    veiculoId: uuid('veiculo_id')
      .notNull()
      .references(() => veiculos.id, { onDelete: 'cascade' }),
    status: statusOrdem('status').notNull(),
    descricao: text('descricao').notNull(),
    valorCentavos: integer('valor_centavos').notNull(),
    previsao: timestamp('previsao', { withTimezone: true }),
    atualizadoEm: timestamp('atualizado_em', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex('ordens_oficina_numero').on(t.oficinaId, t.numero)],
);

export const agendamentos = pgTable(
  'agendamentos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    oficinaId: uuid('oficina_id')
      .notNull()
      .references(() => oficinas.id, { onDelete: 'cascade' }),
    clienteId: uuid('cliente_id')
      .notNull()
      .references(() => clientes.id, { onDelete: 'cascade' }),
    servicoId: uuid('servico_id')
      .notNull()
      .references(() => servicos.id),
    inicio: timestamp('inicio', { withTimezone: true }).notNull(),
    criadoEm: criadoEm(),
  },
  // Impede dois agendamentos no mesmo horário, mesmo com corrida entre requisições.
  (t) => [uniqueIndex('agendamentos_oficina_inicio').on(t.oficinaId, t.inicio)],
);

export const modoConversa = pgEnum('modo_conversa', ['bot', 'humano']);

export const conversas = pgTable(
  'conversas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    oficinaId: uuid('oficina_id')
      .notNull()
      .references(() => oficinas.id, { onDelete: 'cascade' }),
    telefone: text('telefone').notNull(),
    nomeContato: text('nome_contato'),
    modo: modoConversa('modo').notNull().default('bot'),
    motivoTransferencia: text('motivo_transferencia'),
    atualizadaEm: timestamp('atualizada_em', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [uniqueIndex('conversas_oficina_telefone').on(t.oficinaId, t.telefone)],
);

export const autorMensagem = pgEnum('autor_mensagem', [
  'cliente',
  'assistente',
  'atendente',
  'sistema',
]);

export const mensagens = pgTable(
  'mensagens',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    conversaId: uuid('conversa_id')
      .notNull()
      .references(() => conversas.id, { onDelete: 'cascade' }),
    autor: autorMensagem('autor').notNull(),
    texto: text('texto').notNull(),
    criadaEm: timestamp('criada_em', { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (t) => [index('mensagens_conversa_criada').on(t.conversaId, t.criadaEm)],
);

// Estoque de peças da oficina. "aplicacao" lista os carros compatíveis, em texto livre.
export const pecas = pgTable(
  'pecas',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    oficinaId: uuid('oficina_id')
      .notNull()
      .references(() => oficinas.id, { onDelete: 'cascade' }),
    codigo: text('codigo').notNull(),
    descricao: text('descricao').notNull(),
    marca: text('marca').notNull(),
    aplicacao: text('aplicacao').notNull(),
    quantidade: integer('quantidade').notNull(),
    precoCentavos: integer('preco_centavos').notNull(),
    localizacao: text('localizacao').notNull(),
  },
  (t) => [uniqueIndex('pecas_oficina_codigo').on(t.oficinaId, t.codigo)],
);

/** Item já resolvido com o preço do banco no momento do orçamento. */
export interface ItemOrcamento {
  tipo: 'peca' | 'servico';
  id: string;
  descricao: string;
  quantidade: number;
  precoUnitarioCentavos: number;
}

// Orçamento enviado ao cliente. Guarda os itens com o preço da época,
// para que uma mudança de preço depois não altere o que o cliente aprovou.
export const orcamentos = pgTable(
  'orcamentos',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    oficinaId: uuid('oficina_id')
      .notNull()
      .references(() => oficinas.id, { onDelete: 'cascade' }),
    ordemId: uuid('ordem_id')
      .notNull()
      .references(() => ordensServico.id, { onDelete: 'cascade' }),
    itens: jsonb('itens').$type<ItemOrcamento[]>().notNull(),
    totalCentavos: integer('total_centavos').notNull(),
    observacao: text('observacao'),
    enviadoEm: timestamp('enviado_em', { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [index('orcamentos_ordem').on(t.ordemId)],
);

export const clientesRelations = relations(clientes, ({ many }) => ({
  veiculos: many(veiculos),
}));

export const veiculosRelations = relations(veiculos, ({ one, many }) => ({
  cliente: one(clientes, {
    fields: [veiculos.clienteId],
    references: [clientes.id],
  }),
  ordens: many(ordensServico),
}));

export const ordensRelations = relations(ordensServico, ({ one }) => ({
  veiculo: one(veiculos, {
    fields: [ordensServico.veiculoId],
    references: [veiculos.id],
  }),
}));

export type Oficina = typeof oficinas.$inferSelect;
export type Peca = typeof pecas.$inferSelect;
export type Orcamento = typeof orcamentos.$inferSelect;
export type Conversa = typeof conversas.$inferSelect;
export type Mensagem = typeof mensagens.$inferSelect;
export type AutorMensagem = (typeof autorMensagem.enumValues)[number];
export type StatusOrdem = (typeof statusOrdem.enumValues)[number];
