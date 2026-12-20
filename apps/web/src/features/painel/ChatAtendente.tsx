import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { SendHorizontal } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { chaves } from '../../api/chaves';
import { api } from '../../api/cliente';
import { acrescentarMensagem } from '../../api/eventos';
import type { Conversa } from '../../api/tipos';
import { Avatar } from '../../compartilhado/Avatar';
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
    <div className="flex h-[700px] min-w-0 flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/70">
      <header className="flex items-center justify-between gap-3 border-b border-stone-100 px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <Avatar nome={conversa.nomeContato} ativo tamanho="lg" />
          <div className="min-w-0">
            <p className="flex items-center gap-2 truncate text-lg font-bold">
              {nomeDoContato(conversa)} <SeloModo modo={conversa.modo} />
            </p>
            <p className="truncate text-sm text-stone-500">
              {formatarTelefone(conversa.telefone)}
              {conversa.modo === 'humano' && conversa.motivoTransferencia && ` · ${conversa.motivoTransferencia}`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => alternarModo.mutate()}
          disabled={alternarModo.isPending}
          className={`shrink-0 rounded-full px-4 py-2 text-sm font-semibold text-white shadow-sm disabled:opacity-60 ${
            conversa.modo === 'bot' ? 'bg-amber-500 hover:bg-amber-600' : 'bg-marca-700 hover:bg-marca-800'
          }`}
        >
          {conversa.modo === 'bot' ? 'Assumir conversa' : 'Devolver ao assistente'}
        </button>
      </header>

      <div ref={rolagem} className="flex-1 space-y-3 overflow-y-auto bg-fundo-chat/60 px-5 py-4" data-testid="mensagens-painel">
        {mensagens.data?.map((m) => (
          <Bolha key={m.id} mensagem={m} minhas={['assistente', 'atendente', 'sistema']} tema="painel" />
        ))}
      </div>

      <form onSubmit={aoEnviar} className="flex items-center gap-3 border-t border-stone-100 px-4 py-3">
        <input
          value={texto}
          onChange={(e) => setTexto(e.target.value)}
          placeholder={conversa.modo === 'bot' ? 'Responder como atendente (o assistente sai da conversa)' : 'Responder como atendente'}
          aria-label="Resposta do atendente"
          maxLength={2000}
          className="min-w-0 flex-1 rounded-full border border-stone-200 px-4 py-2.5 text-sm outline-none focus:border-marca-600"
        />
        <button
          type="submit"
          aria-label="Enviar"
          disabled={!texto.trim() || responder.isPending}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-marca-600 text-white shadow disabled:opacity-40"
        >
          <SendHorizontal className="size-5" aria-hidden />
        </button>
      </form>
      {responder.isError && <p className="px-5 pb-2 text-xs text-red-700">{responder.error.message}</p>}
    </div>
  );
}
