import type { Mensagem } from '../db/schema';
import { formatarHorario, formatarReais } from '../oficina/horario';
import type { OficinaService } from '../oficina/oficina.service';
import type { Assistente, ContextoAtendimento, RespostaAssistente } from './assistente';

export const PERGUNTA_SERVICO = 'Qual serviço você quer agendar? Responda com o número.';
export const PERGUNTA_HORARIO = 'Qual horário fica melhor? Responda com o número.';
export const PERGUNTA_NOME = 'Para finalizar, qual é o seu nome?';

const normalizar = (t: string) =>
  t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

const INTENCOES = {
  humano: /atendente|humano|pessoa|reclama|falar com|gerente/,
  ordens: /status|ordem|\bos\b|meu carro|minha moto|pronto|previs|ficou|aprova/,
  precos: /preco|quanto|valor|custa|tabela|servicos/,
  agendar: /agend|marcar|horario|vaga|disponiv/,
};

/**
 * Assistente sem IA, para rodar a demo sem chave de API: entende algumas
 * intenções por palavra-chave e conduz o agendamento por menus numerados.
 * O estado do fluxo é lido da última mensagem do próprio assistente.
 */
export class SimuladoAssistente implements Assistente {
  readonly nome = 'simulado' as const;

  constructor(private readonly oficinas: OficinaService) {}

  async responder(ctx: ContextoAtendimento): Promise<RespostaAssistente> {
    const ultimaCliente = [...ctx.historico].reverse().find((m) => m.autor === 'cliente');
    const texto = normalizar(ultimaCliente?.texto ?? '');
    const anterior = ultimaDoAssistenteAntes(ctx.historico, ultimaCliente);
    const usar = (nome: string) => {
      const f = ctx.ferramentas.find((x) => x.nome === nome);
      if (!f) throw new Error(`Ferramenta ${nome} indisponível`);
      return f;
    };

    if (INTENCOES.humano.test(texto)) {
      await usar('transferir_para_atendente').executar({ motivo: 'Cliente pediu atendente' });
      return resposta('Certo! Já chamei um atendente, ele vai te responder por aqui em instantes.', ['transferir_para_atendente']);
    }

    const numero = /^\d{1,2}$/.test(texto) ? Number(texto) : undefined;
    const servicos = await this.oficinas.listarServicos(ctx.oficina.id);

    if (anterior?.includes(PERGUNTA_SERVICO) && numero) {
      const servico = servicos[numero - 1];
      if (!servico) return resposta(`Não achei a opção ${numero}. ${PERGUNTA_SERVICO}`);
      return this.oferecerHorarios(ctx, servico.nome);
    }

    if (anterior?.includes(PERGUNTA_HORARIO) && numero) {
      const servico = servicos.find((s) => anterior.includes(`Serviço: ${s.nome}.`));
      const horarios = await this.oficinas.horariosDisponiveis(ctx.oficina, { agora: ctx.agora, limite: 5 });
      const horario = horarios[numero - 1];
      if (!servico || !horario) return resposta(`Não achei a opção ${numero}. ${PERGUNTA_HORARIO}`);
      const cliente = await this.oficinas.clientePorTelefone(ctx.oficina.id, ctx.conversa.telefone);
      if (!cliente) {
        return resposta(`Serviço: ${servico.nome}. Horário: ${formatarHorario(horario)}.\n${PERGUNTA_NOME}`);
      }
      return this.agendar(ctx, servico.id, horario);
    }

    if (anterior?.includes(PERGUNTA_NOME) && ultimaCliente) {
      const servico = servicos.find((s) => anterior.includes(`Serviço: ${s.nome}.`));
      const horarios = await this.oficinas.horariosDisponiveis(ctx.oficina, { agora: ctx.agora, limite: 20 });
      const horario = horarios.find((h) => anterior.includes(`Horário: ${formatarHorario(h)}.`));
      if (!servico || !horario) return this.oferecerHorarios(ctx);
      return this.agendar(ctx, servico.id, horario, ultimaCliente.texto.trim());
    }

    if (INTENCOES.ordens.test(texto)) {
      const ordens = await usar('consultar_ordens_de_servico').executar({});
      return resposta(`Encontrei isto no sistema:\n${ordens.replace(/ \| /g, '\n')}`, ['consultar_ordens_de_servico']);
    }

    if (INTENCOES.agendar.test(texto)) {
      const lista = servicos.map((s, i) => `${i + 1}. ${s.nome} - ${formatarReais(s.precoCentavos)}`).join('\n');
      return resposta(`${lista}\n\n${PERGUNTA_SERVICO}`);
    }

    if (INTENCOES.precos.test(texto)) {
      const lista = servicos.map((s) => `- ${s.nome}: ${formatarReais(s.precoCentavos)}`).join('\n');
      return resposta(`Nossos valores:\n${lista}\n\nQuer agendar algum? É só escrever "agendar".`, ['listar_servicos']);
    }

    return resposta(
      `Olá! Sou o assistente da ${ctx.oficina.nome} (modo demonstração, sem IA). Posso ajudar com:\n` +
        '- "status do meu carro"\n- "preços"\n- "agendar"\n- "falar com atendente"',
    );
  }

  private async oferecerHorarios(ctx: ContextoAtendimento, servico?: string): Promise<RespostaAssistente> {
    const horarios = await this.oficinas.horariosDisponiveis(ctx.oficina, { agora: ctx.agora, limite: 5 });
    if (horarios.length === 0) return resposta('Não tenho horários livres nos próximos dias. Vou chamar um atendente.');
    const lista = horarios.map((h, i) => `${i + 1}. ${formatarHorario(h)}`).join('\n');
    return resposta(`Serviço: ${servico}.\nHorários livres:\n${lista}\n\n${PERGUNTA_HORARIO}`, ['horarios_disponiveis']);
  }

  private async agendar(ctx: ContextoAtendimento, servicoId: string, inicio: Date, nome?: string) {
    const f = ctx.ferramentas.find((x) => x.nome === 'agendar_servico')!;
    const resultado = await f.executar({ servico_id: servicoId, inicio: inicio.toISOString(), nome_cliente: nome });
    const texto = resultado.startsWith('Agendado')
      ? `${resultado} Te esperamos! Se precisar remarcar, é só chamar.`
      : resultado;
    return resposta(texto, ['agendar_servico']);
  }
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
