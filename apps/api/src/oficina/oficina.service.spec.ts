import type { ConexaoDb } from '../db/database';
import type { Oficina } from '../db/schema';
import { SLUG_DEMO } from '../db/seed';
import { bancoDeTeste } from '../../test/banco-teste';
import { instanteLocal } from './horario';
import { AgendamentoInvalidoError, OficinaService } from './oficina.service';

// Segunda-feira, 21/12/2026, 09:30 em São Paulo.
const AGORA = new Date('2026-12-21T09:30:00-03:00');

describe('OficinaService', () => {
  let conexao: ConexaoDb;
  let servico: OficinaService;
  let oficina: Oficina;

  beforeAll(async () => {
    conexao = await bancoDeTeste(AGORA);
    servico = new OficinaService(conexao.db);
    oficina = await servico.porSlug(SLUG_DEMO);
  });

  afterAll(() => conexao.fechar());

  it('lista as ordens do cliente pelo telefone, mais recentes primeiro', async () => {
    const ordens = await servico.ordensDoCliente(oficina.id, '5535999990002');
    expect(ordens.map((o) => o.numero)).toEqual([1043, 1038]);
    expect(ordens[0]?.veiculo.placa).toBe('QWE4R56');
  });

  it('não devolve ordens para telefone desconhecido', async () => {
    expect(await servico.ordensDoCliente(oficina.id, '5511000000000')).toEqual([]);
  });

  it('oferece horários a partir de 1h de antecedência, pulando o almoço', async () => {
    const horarios = await servico.horariosDisponiveis(oficina, { agora: AGORA, limite: 4 });
    expect(horarios.map((h) => h.toISOString())).toEqual([
      instanteLocal('2026-12-21', 11).toISOString(),
      instanteLocal('2026-12-21', 13).toISOString(),
      instanteLocal('2026-12-21', 14).toISOString(),
      instanteLocal('2026-12-21', 15).toISOString(),
    ]);
  });

  it('não abre no domingo e fecha meio-dia no sábado', async () => {
    expect(await servico.horariosDisponiveis(oficina, { data: '2026-12-27', agora: AGORA })).toEqual([]);
    const sabado = await servico.horariosDisponiveis(oficina, { data: '2026-12-26', agora: AGORA, limite: 20 });
    expect(sabado).toHaveLength(4); // 8h, 9h, 10h, 11h
  });

  it('agenda, cria o cliente novo e tira o horário da lista', async () => {
    const [troca] = (await servico.listarServicos(oficina.id)).filter((s) => s.nome.startsWith('Troca de óleo'));
    const inicio = instanteLocal('2026-12-22', 10);

    const { cliente } = await servico.agendar({
      oficina, telefone: '5511988887777', nome: 'Ana Lima', servicoId: troca!.id, inicio, agora: AGORA,
    });
    expect(cliente.nome).toBe('Ana Lima');

    const livres = await servico.horariosDisponiveis(oficina, { data: '2026-12-22', agora: AGORA, limite: 20 });
    expect(livres.map((h) => h.getTime())).not.toContain(inicio.getTime());

    await expect(
      servico.agendar({ oficina, telefone: '5535999990001', servicoId: troca!.id, inicio, agora: AGORA }),
    ).rejects.toThrow('acabou de ser ocupado');
  });

  it('recusa horário fora do expediente e cliente novo sem nome', async () => {
    const [qualquer] = await servico.listarServicos(oficina.id);
    await expect(
      servico.agendar({ oficina, telefone: '5535999990001', servicoId: qualquer!.id, inicio: instanteLocal('2026-12-22', 20), agora: AGORA }),
    ).rejects.toBeInstanceOf(AgendamentoInvalidoError);
    await expect(
      servico.agendar({ oficina, telefone: '5500000000000', servicoId: qualquer!.id, inicio: instanteLocal('2026-12-23', 9), agora: AGORA }),
    ).rejects.toThrow('pergunte o nome');
  });
});
