import { bancoDeTeste } from '../../test/banco-teste';
import { ClientesService } from '../clientes/clientes.service';
import { instanteLocal } from '../comum/tempo';
import type { ConexaoDb } from '../database/database';
import type { Oficina } from '../database/schema';
import { SLUG_DEMO } from '../database/seed';
import { OficinasService } from '../oficinas/oficinas.service';
import { OrdensService } from '../ordens/ordens.service';
import { AgendaService, AgendamentoInvalidoError } from './agenda.service';

// Segunda-feira, 21/12/2026, 09:30 em São Paulo.
const AGORA = new Date('2026-12-21T09:30:00-03:00');

describe('AgendaService e OrdensService', () => {
  let conexao: ConexaoDb;
  let agenda: AgendaService;
  let ordens: OrdensService;
  let clientes: ClientesService;
  let oficina: Oficina;

  beforeAll(async () => {
    conexao = await bancoDeTeste(AGORA);
    clientes = new ClientesService(conexao.db);
    agenda = new AgendaService(conexao.db, clientes);
    ordens = new OrdensService(conexao.db, clientes);
    oficina = await new OficinasService(conexao.db).porSlug(SLUG_DEMO);
  });

  afterAll(() => conexao.fechar());

  const servicoChamado = async (prefixo: string) =>
    (await agenda.listarServicos(oficina.id)).find((s) => s.nome.startsWith(prefixo))!;

  it('lista as ordens do cliente pelo telefone, mais recentes primeiro', async () => {
    const lista = await ordens.doCliente(oficina.id, '5535999990002');
    expect(lista.map((o) => o.numero)).toEqual([1043, 1038]);
    expect(lista[0]?.veiculo.placa).toBe('QWE4R56');
  });

  it('não devolve ordens para telefone desconhecido', async () => {
    expect(await ordens.doCliente(oficina.id, '5511000000000')).toEqual([]);
  });

  it('oferece horários a partir de 1h de antecedência, pulando o almoço', async () => {
    const horarios = await agenda.horariosDisponiveis(oficina, { agora: AGORA, limite: 4 });
    expect(horarios).toEqual([11, 13, 14, 15].map((h) => instanteLocal('2026-12-21', h)));
  });

  it('agenda, cria o cliente novo e tira o horário da lista', async () => {
    const troca = await servicoChamado('Troca de óleo');
    const inicio = instanteLocal('2026-12-22', 10);

    const { cliente } = await agenda.agendar({
      oficina, telefone: '5511988887777', nome: 'Ana Lima', servicoId: troca.id, inicio, agora: AGORA,
    });
    expect(cliente.nome).toBe('Ana Lima');

    const livres = await agenda.horariosDisponiveis(oficina, { data: '2026-12-22', agora: AGORA, limite: 20 });
    expect(livres).not.toContainEqual(inicio);

    await expect(
      agenda.agendar({ oficina, telefone: '5535999990001', servicoId: troca.id, inicio, agora: AGORA }),
    ).rejects.toThrow('acabou de ser ocupado');
  });

  it('se o horário já está ocupado, não deixa o cliente novo cadastrado pela metade', async () => {
    const troca = await servicoChamado('Troca de óleo');
    const inicio = instanteLocal('2026-12-23', 9);
    await agenda.agendar({ oficina, telefone: '5535999990001', servicoId: troca.id, inicio, agora: AGORA });

    await expect(
      agenda.agendar({ oficina, telefone: '5511900001111', nome: 'Rafael', servicoId: troca.id, inicio, agora: AGORA }),
    ).rejects.toBeInstanceOf(AgendamentoInvalidoError);
    expect(await clientes.porTelefone(oficina.id, '5511900001111')).toBeUndefined();
  });

  it('recusa horário fora do expediente e cliente novo sem nome', async () => {
    const qualquer = await servicoChamado('Alinhamento');
    await expect(
      agenda.agendar({ oficina, telefone: '5535999990001', servicoId: qualquer.id, inicio: instanteLocal('2026-12-22', 20), agora: AGORA }),
    ).rejects.toBeInstanceOf(AgendamentoInvalidoError);
    await expect(
      agenda.agendar({ oficina, telefone: '5500000000000', servicoId: qualquer.id, inicio: instanteLocal('2026-12-24', 9), agora: AGORA }),
    ).rejects.toThrow('pergunte o nome');
  });
});
