import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, chaves, type Conversa } from '../lib/api';
import { acrescentarMensagem } from '../lib/eventos';
import { formatarHora, formatarTelefone } from '../lib/formato';
import { Bolha } from './Bolha';
import { useRolarParaFim } from './useRolarParaFim';

export function SeloModo({ modo }: { modo: Conversa['modo'] }) {
  return modo === 'bot' ? (
    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-medium text-teal-800">Assistente</span>
  ) : (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">Humano</span>
  );
}

const nomeDe = (c: Conversa) => c.nomeContato ?? formatarTelefone(c.telefone);

/** Painel do atendente: todas as conversas, com opção de assumir e responder. */
export function Painel({
  selecionada,
  aoSelecionar,
  digitando,
}: {
  selecionada?: string;
  aoSelecionar: (id: string) => void;
  digitando: ReadonlySet<string>;
}) {
  const conversas = useQuery({ queryKey: chaves.conversas, queryFn: api.conversas });
  const atual = conversas.data?.find((c) => c.id === selecionada) ?? conversas.data?.[0];

  return (
    <section aria-label="Painel da oficina" className="flex h-[640px] overflow-hidden rounded-xl border border-stone-200 bg-white shadow-sm">
      <aside className="flex w-56 shrink-0 flex-col border-r border-stone-200">
        <h2 className="border-b border-stone-200 px-3 py-2.5 text-sm font-semibold">Conversas</h2>
        <ul className="flex-1 overflow-y-auto" aria-label="Lista de conversas">
          {conversas.isPending && <li className="p-3 text-xs text-stone-500">Carregando…</li>}
          {conversas.data?.length === 0 && (
            <li className="p-3 text-xs text-stone-500">Nenhuma conversa ainda. Mande uma mensagem pelo celular ao lado.</li>
          )}
          {conversas.data?.map((c) => (
            <li key={c.id}>
              <button
                type="button"
                onClick={() => aoSelecionar(c.id)}
                aria-current={c.id === atual?.id}
                className={`w-full border-b border-stone-100 px-3 py-2 text-left hover:bg-stone-50 ${c.id === atual?.id ? 'bg-stone-100' : ''}`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="truncate text-sm font-medium">{nomeDe(c)}</span>
                  <SeloModo modo={c.modo} />
                </div>
                <p className="mt-0.5 truncate text-xs text-stone-500">
                  {digitando.has(c.telefone) ? <em className="text-teal-700">assistente digitando…</em> : (c.ultimaMensagem?.texto ?? '')}
                </p>
                {c.ultimaMensagem && <p className="text-[10px] text-stone-400">{formatarHora(c.ultimaMensagem.criadaEm)}</p>}
              </button>
            </li>
          ))}
        </ul>
      </aside>
      {atual ? <ChatAtendente key={atual.id} conversa={atual} /> : <div className="grid flex-1 place-items-center text-sm text-stone-500">Selecione uma conversa</div>}
    </section>
  );
}

function ChatAtendente({ conversa }: { conversa: Conversa }) {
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
            {nomeDe(conversa)} <SeloModo modo={conversa.modo} />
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
          className="min-w-0 flex-1 rounded-md border border-stone-300 px-3 py-2 text-sm outline-none focus:border-teal-600"
        />
        <button type="submit" disabled={!texto.trim() || responder.isPending} className="rounded-md bg-stone-900 px-4 text-sm text-white disabled:opacity-40">
          Enviar
        </button>
      </form>
    </div>
  );
}
