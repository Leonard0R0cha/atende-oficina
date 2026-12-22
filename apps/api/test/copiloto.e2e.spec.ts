import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import type { ConexaoDb } from '../src/database/database';
import { oficinas, pecas } from '../src/database/schema';
import type { FilaAtendimento } from '../src/fila/fila';
import { montarApp } from './app-teste';

type Peca = { id: string; codigo: string; quantidade: number };
type Ordem = { id: string; numero: number; status: string; valorCentavos: number };

describe('Estoque, assistente interno e orçamentos (e2e)', () => {
  let app: INestApplication;
  let conexao: ConexaoDb;
  let fila: FilaAtendimento;
  const http = () => request(app.getHttpServer());
  const perguntar = (texto: string) => http().post('/api/oficinas/demo/copiloto').send({ mensagens: [{ papel: 'equipe', texto }] });
  const ordem = async (numero: number): Promise<Ordem> =>
    ((await http().get('/api/oficinas/demo/ordens').expect(200)).body as Ordem[]).find((o) => o.numero === numero)!;
  const peca = async (busca: string): Promise<Peca> =>
    ((await http().get('/api/oficinas/demo/pecas').query({ busca }).expect(200)).body as Peca[])[0]!;

  beforeAll(async () => {
    ({ app, conexao, fila } = await montarApp());
  });
  afterAll(() => app.close());

  describe('busca no estoque', () => {
    it('traz só a peça do carro pedido, sem diferenciar acento', async () => {
      const r = await http().get('/api/oficinas/demo/pecas').query({ busca: 'pastilha do Ônix' }).expect(200);
      expect(r.body.map((p: Peca) => p.codigo)).toEqual(['PST-ONX20']);

      const oleo = await http().get('/api/oficinas/demo/pecas').query({ busca: 'oleo 5w30' }).expect(200);
      expect(oleo.body.map((p: Peca) => p.codigo)).toEqual(['OLE-5W30']);
    });

    it('sem busca, lista o estoque inteiro', async () => {
      const r = await http().get('/api/oficinas/demo/pecas').expect(200);
      expect(r.body).toHaveLength(14);
    });
  });

  describe('assistente interno (simulado)', () => {
    it('responde quantas peças tem e onde estão', async () => {
      const r = await perguntar('Tem pastilha de freio do Onix?').expect(200);
      expect(r.body.texto).toContain('Pastilha de freio dianteira (jogo) Cobreq');
      expect(r.body.texto).toContain('4 na Prateleira B2');
      expect(r.body.rascunho).toBeNull();
    });

    it('consulta a situação de uma OS', async () => {
      const r = await perguntar('situação da OS 1044').expect(200);
      expect(r.body.texto).toContain('OS #1044');
      expect(r.body.texto).toContain('aguardando peça');
    });

    it('monta o rascunho com peças do carro da OS e a mão de obra, com preço do banco', async () => {
      const r = await perguntar('Orçamento da OS 1043: pastilha dianteira gasta e disco empenado').expect(200);
      const { rascunho } = r.body;
      expect(rascunho.ordem).toMatchObject({ numero: 1043, cliente: 'Maria Souza' });
      expect(rascunho.itens.map((i: { descricao: string }) => i.descricao)).toEqual([
        'Pastilha de freio dianteira (jogo) Cobreq',
        'Disco de freio dianteiro (par) Fremax',
        'Troca de pastilhas de freio',
      ]);
      expect(rascunho.totalCentavos).toBe(18900 + 42000 + 26000);
      expect(rascunho.avisos).toEqual([]);
      expect(r.body.texto).toContain('Total: R$');
    });

    it('avisa quando a peça do carro está sem estoque', async () => {
      const r = await perguntar('monta orçamento da OS 1042: pastilha de freio').expect(200);
      expect(r.body.rascunho.avisos).toEqual(['Pastilha de freio dianteira (jogo) (PST-GOL16) está sem estoque: precisa encomendar.']);
    });

    it('pede a OS quando o relato não diz qual é', async () => {
      const r = await perguntar('faz um orçamento de pastilha').expect(200);
      expect(r.body.texto).toContain('número da OS ou a placa');
      expect(r.body.rascunho).toBeNull();
    });

    it('valida a conversa enviada', async () => {
      await http()
        .post('/api/oficinas/demo/copiloto')
        .send({ mensagens: [{ papel: 'assistente', texto: 'oi' }] })
        .expect(400);
    });
  });

  describe('orçamentos', () => {
    it('recalcula o rascunho somando itens repetidos e ignora qualquer preço enviado', async () => {
      const pastilha = await peca('pastilha onix');
      const r = await http()
        .post('/api/oficinas/demo/orcamentos/rascunho')
        .send({ itens: [
          { tipo: 'peca', id: pastilha.id, quantidade: 1, precoUnitarioCentavos: 1 },
          { tipo: 'peca', id: pastilha.id, quantidade: 4 },
        ] })
        .expect(201);
      expect(r.body.itens).toEqual([expect.objectContaining({ quantidade: 5, precoUnitarioCentavos: 18900, subtotalCentavos: 94500 })]);
      expect(r.body.avisos).toEqual(['Pastilha de freio dianteira (jogo) (PST-ONX20): só 4 em estoque, o orçamento pede 5.']);
    });

    it('não aceita peça de outra oficina', async () => {
      const [outra] = await conexao.db.insert(oficinas).values({ slug: 'outra-oficina', nome: 'Outra', telefone: '-', endereco: '-' }).returning();
      const [alheia] = await conexao.db
        .insert(pecas)
        .values({ oficinaId: outra!.id, codigo: 'X', descricao: 'Peça alheia', marca: '-', aplicacao: '-', quantidade: 9, precoCentavos: 100, localizacao: '-' })
        .returning();
      const r = await http()
        .post('/api/oficinas/demo/orcamentos/rascunho')
        .send({ itens: [{ tipo: 'peca', id: alheia!.id, quantidade: 1 }] })
        .expect(400);
      expect(r.body.message).toBe('Peça não encontrada no estoque desta oficina.');
    });

    it('não envia orçamento de OS já entregue', async () => {
      const entregue = await ordem(1038);
      const pastilha = await peca('pastilha onix');
      await http()
        .post('/api/oficinas/demo/orcamentos')
        .send({ ordemId: entregue.id, itens: [{ tipo: 'peca', id: pastilha.id, quantidade: 1 }] })
        .expect(400);
    });

    it('envia: atualiza a OS, manda o WhatsApp do cliente e o "aprovo" vai para um atendente', async () => {
      const os = await ordem(1043);
      const pastilha = await peca('pastilha onix');
      const disco = await peca('disco onix');

      const r = await http()
        .post('/api/oficinas/demo/orcamentos')
        .send({ ordemId: os.id, itens: [{ tipo: 'peca', id: pastilha.id, quantidade: 1 }, { tipo: 'peca', id: disco.id, quantidade: 1 }] })
        .expect(201);
      expect(r.body.orcamento.totalCentavos).toBe(60900);
      expect(r.body.mensagem.autor).toBe('atendente');
      expect(r.body.mensagem.texto).toContain('Olá, Maria! Segue o orçamento da OS #1043');
      expect(r.body.mensagem.texto).toContain('Total: R$');

      expect(await ordem(1043)).toMatchObject({ status: 'aguardando_aprovacao', valorCentavos: 60900 });

      await http().post('/api/whatsapp/demo/mensagens').send({ telefone: '5535999990002', texto: 'APROVO' }).expect(202);
      await fila.ocioso();
      const conversas = await http().get('/api/oficinas/demo/conversas').expect(200);
      expect(conversas.body.find((c: { id: string }) => c.id === r.body.conversaId)).toMatchObject({ modo: 'humano' });
    });
  });
});
