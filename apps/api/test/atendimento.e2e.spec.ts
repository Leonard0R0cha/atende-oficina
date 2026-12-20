import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AgendaService } from '../src/agenda/agenda.service';
import { AppModule } from '../src/app.module';
import { ASSISTENTE, type Assistente, type ContextoAtendimento } from '../src/atendimento/assistente/assistente';
import { AtendimentoService, RELOGIO } from '../src/atendimento/atendimento.service';
import { SimuladoAssistente } from '../src/atendimento/assistente/simulado.assistente';
import { configurarApp } from '../src/configurar-app';
import { ConversasService } from '../src/conversas/conversas.service';
import { CONEXAO_DB, type ConexaoDb } from '../src/database/database';
import { oficinas } from '../src/database/schema';
import { FILA, type FilaAtendimento } from '../src/fila/fila';
import { OficinasService } from '../src/oficinas/oficinas.service';
import { bancoDeTeste } from './banco-teste';

const AGORA = new Date('2026-12-21T09:30:00-03:00');

/** Assistente controlado pelo teste: decide o que responder a cada chamada. */
class AssistenteFalso implements Assistente {
  readonly nome = 'simulado' as const;
  chamadas: ContextoAtendimento[] = [];
  comportamento: (ctx: ContextoAtendimento) => Promise<{ texto: string; recusou?: boolean }> =
    async () => ({ texto: 'resposta do bot' });

  async responder(ctx: ContextoAtendimento) {
    this.chamadas.push(ctx);
    return { ferramentasUsadas: [], ...(await this.comportamento(ctx)) };
  }
}

async function montarApp(assistente?: Assistente) {
  const conexao = await bancoDeTeste(AGORA);
  const builder = Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(CONEXAO_DB)
    .useValue(conexao)
    .overrideProvider(RELOGIO)
    .useValue(() => AGORA);
  if (assistente) builder.overrideProvider(ASSISTENTE).useValue(assistente);

  const modulo = await builder.compile();
  const app = modulo.createNestApplication();
  configurarApp(app, { CORS_ORIGIN: '*' });
  await app.init();
  return { app, conexao, fila: app.get<FilaAtendimento>(FILA) };
}

const enviar = (app: INestApplication, telefone: string, texto: string) =>
  request(app.getHttpServer()).post('/api/whatsapp/demo/mensagens').send({ telefone, texto });

describe('Atendimento com o assistente simulado (e2e)', () => {
  let app: INestApplication;
  let fila: FilaAtendimento;

  beforeAll(async () => {
    ({ app, fila } = await montarApp());
  });
  afterAll(() => app.close());

  it('valida o payload do webhook', async () => {
    const r = await enviar(app, '123', '').expect(400);
    expect(r.body.message).toEqual(['telefone: telefone inválido', 'texto: mensagem vazia']);
  });

  it('responde 404 para oficina inexistente', async () => {
    await request(app.getHttpServer())
      .post('/api/whatsapp/nao-existe/mensagens')
      .send({ telefone: '5535999990001', texto: 'oi' })
      .expect(404);
  });

  it('responde o status do carro buscando as ordens do próprio cliente', async () => {
    const r = await enviar(app, '(35) 99999-0001', 'meu carro já está pronto?').expect(202);
    await fila.ocioso();

    const mensagens = await request(app.getHttpServer())
      .get(`/api/oficinas/demo/conversas/${r.body.conversaId}/mensagens`)
      .expect(200);
    const resposta = mensagens.body.at(-1);
    expect(resposta.autor).toBe('assistente');
    expect(resposta.texto).toContain('OS #1042');
    expect(resposta.texto).not.toContain('#1043'); // ordem de outro cliente
  });

  it('agenda pelo fluxo de menus e o horário aparece no painel', async () => {
    const tel = '5511911112222';
    for (const texto of ['quero agendar', '6', '1', 'Bruno Costa']) {
      await enviar(app, tel, texto).expect(202);
      await fila.ocioso();
    }
    const agenda = await request(app.getHttpServer()).get('/api/oficinas/demo/agendamentos').expect(200);
    expect(agenda.body).toEqual([
      expect.objectContaining({ cliente: 'Bruno Costa', servico: 'Troca de óleo e filtro', inicio: '2026-12-21T14:00:00.000Z' }),
    ]);
  });

  it('se o horário mostrado é ocupado antes da escolha, avisa e não agenda outro no lugar', async () => {
    const tel = '5511922223333';
    for (const texto of ['quero agendar', '1']) {
      await enviar(app, tel, texto).expect(202);
      await fila.ocioso();
    }
    // Outro cliente pega o primeiro horário da lista enquanto este ainda decide.
    const agenda = app.get(AgendaService);
    const oficina = await app.get(OficinasService).porSlug('demo');
    const [primeiro] = await agenda.horariosDisponiveis(oficina, { agora: AGORA, limite: 1 });
    const [servico] = await agenda.listarServicos(oficina.id);
    await agenda.agendar({ oficina, telefone: '5535999990003', servicoId: servico!.id, inicio: primeiro!, agora: AGORA });

    const { body } = await enviar(app, tel, '1').expect(202);
    await fila.ocioso();

    const mensagens = await request(app.getHttpServer()).get(`/api/oficinas/demo/conversas/${body.conversaId}/mensagens`);
    expect(mensagens.body.at(-1).texto).toContain('Esse horário acabou de ser ocupado.');
    const agendamentos = await request(app.getHttpServer()).get('/api/oficinas/demo/agendamentos');
    expect(agendamentos.body.map((a: { telefone: string }) => a.telefone)).not.toContain(tel);
  });
});

describe('Orquestração do atendimento (e2e)', () => {
  let app: INestApplication;
  let conexao: ConexaoDb;
  let fila: FilaAtendimento;
  const assistente = new AssistenteFalso();

  beforeAll(async () => {
    ({ app, conexao, fila } = await montarApp(assistente));
  });
  afterAll(() => app.close());
  beforeEach(() => {
    assistente.chamadas = [];
    assistente.comportamento = async () => ({ texto: 'resposta do bot' });
  });

  const mensagensDa = async (conversaId: string) =>
    (await request(app.getHttpServer()).get(`/api/oficinas/demo/conversas/${conversaId}/mensagens`)).body as {
      autor: string;
      texto: string;
    }[];

  it('quando o atendente responde, o assistente sai da conversa até ser devolvida', async () => {
    const { body } = await enviar(app, '5535999990003', 'oi').expect(202);
    await fila.ocioso();
    expect(assistente.chamadas).toHaveLength(1);

    await request(app.getHttpServer())
      .post(`/api/oficinas/demo/conversas/${body.conversaId}/mensagens`)
      .send({ texto: 'Oi Carlos, aqui é o Pedro da oficina.' })
      .expect(201);

    await enviar(app, '5535999990003', 'beleza, obrigado').expect(202);
    await fila.ocioso();
    expect(assistente.chamadas).toHaveLength(1); // não respondeu em modo humano

    const devolvida = await request(app.getHttpServer())
      .post(`/api/oficinas/demo/conversas/${body.conversaId}/devolver`)
      .expect(201);
    expect(devolvida.body.modo).toBe('bot');
  });

  it('com várias mensagens seguidas, responde uma vez só, já vendo todas', async () => {
    const oficina = await app.get(OficinasService).porSlug('demo');
    const conversas = app.get(ConversasService);
    const tarefas = [];
    for (const texto of ['oi', 'tudo bem?', 'queria saber do meu carro']) {
      const { conversa, mensagem } = await conversas.registrarEntrada({ oficinaId: oficina.id, telefone: '5535999990002', texto });
      tarefas.push({ conversaId: conversa.id, mensagemId: mensagem.id });
    }
    const atendimento = app.get(AtendimentoService);
    for (const t of tarefas) await atendimento.processar(t);

    expect(assistente.chamadas).toHaveLength(1);
    expect(assistente.chamadas[0]!.historico.map((m) => m.texto)).toEqual(['oi', 'tudo bem?', 'queria saber do meu carro']);
  });

  it('se a fila entrega a mesma tarefa de novo, não responde duas vezes', async () => {
    const { body } = await enviar(app, '5511977770000', 'oi').expect(202);
    await fila.ocioso();
    await app.get(AtendimentoService).processar(body); // reentrega da mesma tarefa
    expect(assistente.chamadas).toHaveLength(1);
    expect((await mensagensDa(body.conversaId)).filter((m) => m.autor === 'assistente')).toHaveLength(1);
  });

  it('se a IA falha, o cliente recebe aviso e a conversa vai para um humano', async () => {
    assistente.comportamento = async () => {
      throw new Error('API fora do ar');
    };
    const { body } = await enviar(app, '5511933334444', 'oi').expect(202);
    await fila.ocioso();

    const conversa = await app.get(ConversasService).porIdSemTenant(body.conversaId);
    expect(conversa.modo).toBe('humano');
    expect((await mensagensDa(body.conversaId)).at(-1)?.texto).toContain('um atendente vai continuar');
  });

  it('se o modelo recusa, transfere para humano', async () => {
    assistente.comportamento = async () => ({ texto: '', recusou: true });
    const { body } = await enviar(app, '5511955556666', 'oi').expect(202);
    await fila.ocioso();
    expect((await app.get(ConversasService).porIdSemTenant(body.conversaId)).modo).toBe('humano');
  });

  it('uma oficina não enxerga conversas de outra', async () => {
    await conexao.db.insert(oficinas).values({ slug: 'outra', nome: 'Outra', telefone: '-', endereco: '-' });
    const { body } = await enviar(app, '5535999990001', 'oi').expect(202);
    await fila.ocioso();

    await request(app.getHttpServer()).get(`/api/oficinas/outra/conversas/${body.conversaId}/mensagens`).expect(404);
    const lista = await request(app.getHttpServer()).get('/api/oficinas/outra/conversas').expect(200);
    expect(lista.body).toEqual([]);
  });

  it('informa banco, fila e assistente no health check', async () => {
    const r = await request(app.getHttpServer()).get('/api/saude').expect(200);
    expect(r.body).toEqual({ status: 'ok', banco: 'pglite', fila: 'memoria', assistente: 'simulado' });
  });
});

// Garante que o simulado está registrado quando não há chave de API.
it('usa o assistente simulado sem ANTHROPIC_API_KEY', async () => {
  const { app } = await montarApp();
  expect(app.get(ASSISTENTE)).toBeInstanceOf(SimuladoAssistente);
  await app.close();
});
