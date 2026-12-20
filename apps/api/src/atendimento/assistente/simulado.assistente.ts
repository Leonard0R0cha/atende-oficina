import type { AgendaService } from '../../agenda/agenda.service';
import type { ClientesService } from '../../clientes/clientes.service';
import { formatarReais } from '../../comum/dinheiro';
import { formatarHorario } from '../../comum/tempo';
import type { Mensagem } from '../../database/schema';
import type { Assistente, ContextoAtendimento, RespostaAssistente } from './assistente';

export const PERGUNTA_SERVICO = 'Qual serviço você quer agendar? Responda com o número.';
export const PERGUNTA_HORARIO = 'Qual horário fica melhor? Responda com o número.';
export const PERGUNTA_NOME = 'Para finalizar, qual é o seu nome?';

const normalizar = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const INTENCOES = {
  humano: /atendente|humano|pessoa|reclama|falar com|gerente|aprov/,
  ordens: /status|ordem|\bos\b|meu carro|minha moto|pronto|previs|ficou/,
  precos: /preco|quanto|valor|custa|tabela|servicos/,
  agendar: /agend|marcar|horario|vaga|disponiv/,
};

/** Acha na mensagem a linha "n. texto" de uma lista numerada. */
function opcaoDaLista(texto: string, numero: number): string | undefined {
  return new RegExp(`^${numero}\\. (.+)$`, 'm').exec(texto)?.[1]?.trim();
}

/**
 * Assistente sem IA, para rodar a demo sem chave de API: entende algumas
 * intenções por palavra-chave e conduz o agendamento por menus numerados.
 * O estado do fluxo é lido da última mensagem do próprio assistente.
 */
export class SimuladoAssistente implements Assistente {
  readonly nome = 'simulado' as const;

  constructor(
    private readonly agenda: AgendaService,
    private readonly clientes: ClientesService,
  ) {}

  async responder(ctx: ContextoAtendimento): Promise<RespostaAssistente> {
    const ultimaCliente = [...ctx.historico].reverse().find((m) => m.autor === 'cliente');
    const texto = normalizar(ultimaCliente?.texto ?? '');
    const anterior = ultimaDoAssistenteAntes(ctx.historico, ultimaCliente);
    const numero = /^\d{1,2}$/.test(texto) ? Number(texto) : undefined;

    if (INTENCOES.humano.test(texto)) {
      await usar(ctx, 'transferir_para_atendente').executar({ motivo: `Cliente escreveu: "${ultimaCliente?.texto}"` });
      return resposta('Certo! Já chamei um atendente, ele vai te responder por aqui em instantes.', ['transferir_para_atendente']);
    }

    const servicos = await this.agenda.listarServicos(ctx.oficina.id);
    const servicoCitado = () => servicos.find((s) => anterior?.includes(`Serviço: ${s.nome}.`));

    if (anterior?.includes(PERGUNTA_SERVICO) && numero) {
      const servico = servicos[numero - 1];
      if (!servico) return resposta(`Não achei a opção ${numero}. ${PERGUNTA_SERVICO}`);
      return this.oferecerHorarios(ctx, servico.nome);
    }

    if (anterior?.includes(PERGUNTA_HORARIO) && numero) {
      const servico = servicoCitado();
      const escolhido = opcaoDaLista(anterior, numero);
      if (!servico || !escolhido) return resposta(`Não achei a opção ${numero}. ${PERGUNTA_HORARIO}`);
      const horario = await this.horarioLivre(ctx, escolhido);
      if (!horario) return this.oferecerHorarios(ctx, servico.nome, 'Esse horário acabou de ser ocupado.');
      const cliente = await this.clientes.porTelefone(ctx.oficina.id, ctx.conversa.telefone);
      if (!cliente) {
        return resposta(`Serviço: ${servico.nome}. Horário: ${formatarHorario(horario)}.\n${PERGUNTA_NOME}`);
      }
      return this.agendar(ctx, servico.id, horario);
    }

    if (anterior?.includes(PERGUNTA_NOME) && ultimaCliente) {
      const servico = servicoCitado();
      const escolhido = /Horário: (.+?)\./.exec(anterior)?.[1];
      const horario = escolhido ? await this.horarioLivre(ctx, escolhido) : undefined;
      if (!servico) return this.listarParaAgendar(servicos);
      if (!horario) return this.oferecerHorarios(ctx, servico.nome, 'Esse horário acabou de ser ocupado.');
      return this.agendar(ctx, servico.id, horario, ultimaCliente.texto.trim());
    }

    if (INTENCOES.ordens.test(texto)) {
      const ordens = await usar(ctx, 'consultar_ordens_de_servico').executar({});
      return resposta(`Encontrei isto no sistema:\n${ordens.replace(/ \| /g, '\n')}`, ['consultar_ordens_de_servico']);
    }

    if (INTENCOES.agendar.test(texto)) return this.listarParaAgendar(servicos);

    if (INTENCOES.precos.test(texto)) {
      const lista = servicos.map((s) => `- ${s.nome}: ${formatarReais(s.precoCentavos)}`).join('\n');
      return resposta(`Nossos valores:\n${lista}\n\nQuer agendar algum? É só escrever "agendar".`, ['listar_servicos']);
    }

    return resposta(
      `Olá! Sou o assistente da ${ctx.oficina.nome} (modo demonstração, sem IA). Posso ajudar com:\n` +
        '- "status do meu carro"\n- "preços"\n- "agendar"\n- "falar com atendente"',
    );
  }

  private listarParaAgendar(servicos: { nome: string; precoCentavos: number }[]) {
    const lista = servicos.map((s, i) => `${i + 1}. ${s.nome} - ${formatarReais(s.precoCentavos)}`).join('\n');
    return resposta(`${lista}\n\n${PERGUNTA_SERVICO}`);
  }

  /** O horário que o cliente viu na lista, se ainda estiver livre. */
  private async horarioLivre(ctx: ContextoAtendimento, formatado: string): Promise<Date | undefined> {
    const livres = await this.agenda.horariosDisponiveis(ctx.oficina, { agora: ctx.agora, limite: 200 });
    return livres.find((h) => formatarHorario(h) === formatado);
  }

  private async oferecerHorarios(ctx: ContextoAtendimento, servico: string, aviso?: string): Promise<RespostaAssistente> {
    const horarios = await this.agenda.horariosDisponiveis(ctx.oficina, { agora: ctx.agora, limite: 5 });
    if (horarios.length === 0) {
      await usar(ctx, 'transferir_para_atendente').executar({ motivo: 'Sem horários livres para agendar' });
      return resposta('Não tenho horários livres nos próximos dias. Já chamei um atendente para te ajudar.', ['transferir_para_atendente']);
    }
    const lista = horarios.map((h, i) => `${i + 1}. ${formatarHorario(h)}`).join('\n');
    const prefixo = aviso ? `${aviso}\n` : '';
    return resposta(`${prefixo}Serviço: ${servico}.\nHorários livres:\n${lista}\n\n${PERGUNTA_HORARIO}`, ['horarios_disponiveis']);
  }

  private async agendar(ctx: ContextoAtendimento, servicoId: string, inicio: Date, nome?: string) {
    const resultado = await usar(ctx, 'agendar_servico').executar({
      servico_id: servicoId,
      inicio: inicio.toISOString(),
      nome_cliente: nome,
    });
    const texto = resultado.startsWith('Agendado') ? `${resultado} Te esperamos! Se precisar remarcar, é só chamar.` : resultado;
    return resposta(texto, ['agendar_servico']);
  }
}

function usar(ctx: ContextoAtendimento, nome: string) {
  const f = ctx.ferramentas.find((x) => x.nome === nome);
  if (!f) throw new Error(`Ferramenta ${nome} indisponível`);
  return f;
}

function resposta(texto: string, ferramentasUsadas: string[] = []): RespostaAssistente {
  return { texto, ferramentasUsadas };
}

function ultimaDoAssistenteAntes(historico: Mensagem[], referencia?: Mensagem): string | undefined {
  const fim = referencia ? historico.indexOf(referencia) : historico.length;
  for (let i = fim - 1; i >= 0; i--) {
    const m = historico[i]!;
    if (m.autor === 'assistente') return m.texto;
    if (m.autor === 'cliente') return undefined;
  }
  return undefined;
}
