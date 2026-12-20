import { useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { chaves } from './chaves';
import { api } from './cliente';
import type { Mensagem } from './tipos';

type EventoMensagem = { conversaId: string; telefone: string; mensagem: Mensagem };
type EventoDigitando = { conversaId: string; telefone: string };

/** Acrescenta a mensagem no cache sem duplicar (ela pode já ter vindo pelo fetch). */
export function acrescentarMensagem(cliente: QueryClient, m: Mensagem): void {
  cliente.setQueryData<Mensagem[]>(chaves.mensagens(m.conversaId), (atual) => {
    if (!atual) return atual; // conversa ainda não aberta: o fetch trará tudo
    return atual.some((x) => x.id === m.id) ? atual : [...atual, m];
  });
}

export type EstadoConexao = 'conectando' | 'conectado' | 'reconectando';

/**
 * Assina os eventos da oficina (SSE) e mantém o cache do TanStack Query em dia.
 * Devolve os telefones com o assistente "digitando" e o estado da conexão.
 */
export function useEventosOficina() {
  const cliente = useQueryClient();
  const [digitando, setDigitando] = useState<ReadonlySet<string>>(new Set());
  const [conexao, setConexao] = useState<EstadoConexao>('conectando');

  useEffect(() => {
    const fonte = new EventSource(api.urlEventos());
    let caiu = false;
    const alterarDigitando = (telefone: string, ativo: boolean) =>
      setDigitando((atual) => {
        const proximo = new Set(atual);
        if (ativo) proximo.add(telefone);
        else proximo.delete(telefone);
        return proximo;
      });

    fonte.onopen = () => {
      setConexao('conectado');
      // O SSE não reenvia o que se perdeu enquanto a conexão estava fora.
      if (caiu) void cliente.invalidateQueries();
      caiu = false;
    };
    fonte.onerror = () => {
      caiu = true;
      setConexao('reconectando'); // o EventSource reconecta sozinho
    };

    fonte.addEventListener('mensagem', (e) => {
      const { telefone, mensagem } = JSON.parse((e as MessageEvent<string>).data) as EventoMensagem;
      acrescentarMensagem(cliente, mensagem);
      if (mensagem.autor !== 'cliente') alterarDigitando(telefone, false);
      void cliente.invalidateQueries({ queryKey: chaves.conversas });
      if (mensagem.autor === 'assistente') void cliente.invalidateQueries({ queryKey: chaves.agendamentos });
    });
    fonte.addEventListener('digitando', (e) => {
      const { telefone } = JSON.parse((e as MessageEvent<string>).data) as EventoDigitando;
      alterarDigitando(telefone, true);
    });
    fonte.addEventListener('conversa', () => {
      void cliente.invalidateQueries({ queryKey: chaves.conversas });
    });

    return () => fonte.close();
  }, [cliente]);

  return { digitando, conexao };
}
