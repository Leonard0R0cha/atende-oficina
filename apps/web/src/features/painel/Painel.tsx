import { useQuery } from '@tanstack/react-query';
import { Search } from 'lucide-react';
import { useState } from 'react';
import { chaves } from '../../api/chaves';
import { api } from '../../api/cliente';
import type { Conversa } from '../../api/tipos';
import { Avatar } from '../../compartilhado/Avatar';
import { formatarHora, nomeDoContato } from '../../compartilhado/formato';
import { ChatAtendente } from './ChatAtendente';
import { SeloModo } from './SeloModo';

type Filtro = 'todas' | 'bot' | 'humano';
const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'todas', rotulo: 'Todas' },
  { valor: 'bot', rotulo: 'Assistente' },
  { valor: 'humano', rotulo: 'Atendente' },
];

const normalizar = (s: string) => s.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();

function combina(c: Conversa, filtro: Filtro, busca: string): boolean {
  if (filtro !== 'todas' && c.modo !== filtro) return false;
  const termo = normalizar(busca.trim());
  if (!termo) return true;
  return normalizar(c.nomeContato ?? '').includes(termo) || c.telefone.includes(termo.replace(/\D/g, '') || '\0');
}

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
  const [filtro, setFiltro] = useState<Filtro>('todas');
  const [busca, setBusca] = useState('');
  const todas = conversas.data ?? [];
  const visiveis = todas.filter((c) => combina(c, filtro, busca));
  const atual = todas.find((c) => c.id === selecionada) ?? visiveis[0] ?? todas[0];
  const contagem = (f: Filtro) => (f === 'todas' ? todas.length : todas.filter((c) => c.modo === f).length);

  return (
    <section aria-label="Painel da oficina" className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]">
      <aside className="flex h-[700px] flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-stone-200/70">
        <div className="space-y-3 border-b border-stone-100 p-4">
          <h2 className="text-lg font-bold">Conversas</h2>
          <label className="flex items-center gap-2 rounded-xl border border-stone-200 px-3 py-2 focus-within:border-marca-600">
            <Search className="size-4 text-stone-400" aria-hidden />
            <input
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              placeholder="Buscar por nome ou telefone"
              aria-label="Buscar conversa"
              className="min-w-0 flex-1 text-sm outline-none"
            />
          </label>
          <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Filtrar conversas">
            {FILTROS.map((f) => (
              <button
                key={f.valor}
                type="button"
                onClick={() => setFiltro(f.valor)}
                aria-pressed={filtro === f.valor}
                className={`flex items-center justify-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${
                  filtro === f.valor ? 'bg-marca-800 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'
                }`}
              >
                {f.rotulo}
                <span className={`rounded-full px-1.5 text-[10px] ${filtro === f.valor ? 'bg-white/20' : 'bg-white'}`}>{contagem(f.valor)}</span>
              </button>
            ))}
          </div>
        </div>

        <ul className="flex-1 overflow-y-auto" aria-label="Lista de conversas">
          {conversas.isPending && <li className="p-4 text-sm text-stone-500">Carregando…</li>}
          {conversas.data?.length === 0 && (
            <li className="p-4 text-sm text-stone-500">Nenhuma conversa ainda. Mande uma mensagem pelo celular ao lado.</li>
          )}
          {todas.length > 0 && visiveis.length === 0 && <li className="p-4 text-sm text-stone-500">Nenhuma conversa com esse filtro.</li>}
          {visiveis.map((c) => {
            const ativa = c.id === atual?.id;
            return (
              <li key={c.id}>
                <button
                  type="button"
                  onClick={() => aoSelecionar(c.id)}
                  aria-current={ativa}
                  className={`flex w-full items-center gap-3 border-l-4 px-4 py-3 text-left ${ativa ? 'border-marca-600 bg-marca-50' : 'border-transparent hover:bg-stone-50'}`}
                >
                  <Avatar nome={c.nomeContato} ativo={ativa} />
                  <span className="min-w-0 flex-1">
                    <span className="flex items-center justify-between gap-2">
                      <span className="truncate font-semibold">{nomeDoContato(c)}</span>
                      {c.ultimaMensagem && <span className="shrink-0 text-xs text-stone-400">{formatarHora(c.ultimaMensagem.criadaEm)}</span>}
                    </span>
                    <span className="mt-0.5 flex items-center justify-between gap-2">
                      <span className="truncate text-sm text-stone-500">
                        {digitando.has(c.telefone) ? <em className="text-marca-700">assistente digitando…</em> : (c.ultimaMensagem?.texto ?? '')}
                      </span>
                      {c.modo === 'humano' && <SeloModo modo={c.modo} />}
                    </span>
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      </aside>

      {atual ? (
        <ChatAtendente key={atual.id} conversa={atual} />
      ) : (
        <div className="grid h-[700px] place-items-center rounded-2xl bg-white text-sm text-stone-500 shadow-sm ring-1 ring-stone-200/70">
          Selecione uma conversa
        </div>
      )}
    </section>
  );
}
