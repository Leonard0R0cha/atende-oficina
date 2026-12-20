import { useQuery } from '@tanstack/react-query';
import { chaves } from '../../api/chaves';
import { api } from '../../api/cliente';
import { formatarHora, nomeDoContato } from '../../compartilhado/formato';
import { ChatAtendente } from './ChatAtendente';
import { SeloModo } from './SeloModo';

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
                  <span className="truncate text-sm font-medium">{nomeDoContato(c)}</span>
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
      {atual ? (
        <ChatAtendente key={atual.id} conversa={atual} />
      ) : (
        <div className="grid flex-1 place-items-center text-sm text-stone-500">Selecione uma conversa</div>
      )}
    </section>
  );
}
