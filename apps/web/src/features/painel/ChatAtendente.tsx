import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { chaves } from '../../api/chaves';
import { api } from '../../api/cliente';
import { acrescentarMensagem } from '../../api/eventos';
import type { Conversa } from '../../api/tipos';
import { Bolha } from '../../compartilhado/Bolha';
import { formatarTelefone, nomeDoContato } from '../../compartilhado/formato';
import { useRolarParaFim } from '../../compartilhado/useRolarParaFim';
import { SeloModo } from './SeloModo';

/** Conversa aberta no painel: histórico, assumir/devolver e resposta do atendente. */
export function ChatAtendente({ conversa }: { conversa: Conversa }) {
  const cliente = useQueryClient();
  const [texto, setTexto] = useState('');
  const mensagens = useQuery({ queryKey: chaves.mensagens(conversa.id), queryFn: () => api.mensagens(conversa.id) });
  const rolagem = useRolarParaFim<HTMLDivElement>(mensagens.data?.length);
  const atualizarConversas = () => cliente.invalidateQueries({ queryKey: chaves.conversas });

  const alternarModo = useMutation({
    mutationFn: () => (conversa.modo === 'bot' ? api.assumir(conversa.id) : api.devolver(conversa.id)),
    onSuccess: atualizarConversas,
  });
  const responder = useMutation({
    mutationFn: (t: string) => api.responderComoAtendente(conversa.id, t),
    onSuccess: (m) => {
      acrescentarMensagem(cliente, m);
      setTexto('');
      return atualizarConversas();
    },
  });

  const aoEnviar = (e: FormEvent) => {
    e.preventDefault();
    if (texto.trim()) responder.mutate(texto.trim());
  };

  return (
    <div className="flex min-w-0 flex-1 flex-col">
      <header className="flex items-center justify-between gap-2 border-b border-stone-200 px-4 py-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 truncate text-sm font-semibold">
            {nomeDoContato(conversa)} <SeloModo modo={conversa.modo} />
          </p>
          <p className="truncate text-xs text-stone-500">
            {formatarTelefone(conversa.telefone)}
            {conversa.modo === 'humano' && conversa.motivoTransferencia && ` · ${conversa.motivoTransferencia}`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => alternarModo.mutate()}
          disabled={alternarModo.isPending}
          className={`shrink-0 rounded-md px-3 py-1.5 text-xs font-medium ${
            conversa.modo === 'bot' ? 'bg-amber-500 text-white hover:bg-amber-600' : 'bg-teal-700 text-white hover:bg-teal-800'
          }`}
        >
          {conversa.modo === 'bot' ? 'Assumir conversa' : 'Devolver ao assistente'}
        </button>
      </header>

      <div ref={rolagem} className="flex-1 space-y-1.5 overflow-y-auto bg-stone-50 p-4" data-testid="mensagens-painel">
        {mensagens.data?.map((m) => (
          <Bolha key={m.id} mensagem={m} minhas={['assistente', 'atendente', 'sistema']} tema="painel" />
        ))}
      </div>

      <form onSubmit={aoEnviar} className="flex gap-2 border-t border-stone-200 p-2">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={conversa.modo === 'bot' ? 'Responder como atendente (o assistente sai da conversa)' : 'Responder como atendente'}
          aria-label="Resposta do atendente"
          maxLength={2000}
          className="min-w-0 flex-1 rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
        />
        <button type="submit" disabled={!texto.trim() || responder.isPending} className="rounded-md bg-stone-900 px-4 text-sm text-white disabled:opacity-40">
          Enviar
        </button>
      </form>
      {responder.isError && <p className="px-3 pb-2 text-xs text-red-700">{responder.error.message}</p>}
    </div>
  );
}
