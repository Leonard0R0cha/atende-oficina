import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { BatteryFull, CalendarCheck, Clock, Headset, SendHorizontal, Signal, Wifi, Wrench, type LucideIcon } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { chaves } from '../../api/chaves';
import { api } from '../../api/cliente';
import type { Oficina } from '../../api/tipos';
import { Bolha } from '../../compartilhado/Bolha';
import { formatarHora } from '../../compartilhado/formato';
import { useRolarParaFim } from '../../compartilhado/useRolarParaFim';
import { PERSONAS, telefoneNovo } from './personas';

const SUGESTOES: { texto: string; Icone: LucideIcon }[] = [
  { texto: 'Meu carro já ficou pronto?', Icone: CalendarCheck },
  { texto: 'Quanto custa a troca de óleo?', Icone: Clock },
  { texto: 'Quero agendar um alinhamento', Icone: Wrench },
  { texto: 'Quero falar com um atendente', Icone: Headset },
];

/** Celular do cliente: manda mensagens como se viessem do WhatsApp. */
export function Simulador({
  oficina,
  digitando,
  aoAtivarConversa,
}: {
  oficina?: Oficina;
  digitando: ReadonlySet<string>;
  aoAtivarConversa: (conversaId: string) => void;
}) {
  const cliente = useQueryClient();
  const [indice, setIndice] = useState(0);
  const [texto, setTexto] = useState('');
  const base = PERSONAS[indice]!;
  const persona = base.telefone ? base : { ...base, telefone: telefoneNovo() };

  const conversas = useQuery({ queryKey: chaves.conversas, queryFn: api.conversas });
  const conversaId = conversas.data?.find((c) => c.telefone === persona.telefone)?.id;
  const mensagens = useQuery({
    queryKey: chaves.mensagens(conversaId ?? ''),
    queryFn: () => api.mensagens(conversaId!),
    enabled: Boolean(conversaId),
  });
  const lista = conversaId ? (mensagens.data ?? []) : [];
  const rolagem = useRolarParaFim<HTMLDivElement>(lista.length);

  const enviar = useMutation({
    mutationFn: (t: string) => api.enviarComoCliente(persona.telefone, t, base.telefone ? persona.nome : undefined),
    onSuccess: async ({ conversaId: id }) => {
      aoAtivarConversa(id);
      await cliente.invalidateQueries({ queryKey: chaves.conversas });
      await cliente.invalidateQueries({ queryKey: chaves.mensagens(id) });
    },
  });

  const mandar = (t: string) => {
    const limpo = t.trim();
    if (!limpo || enviar.isPending) return;
    enviar.mutate(limpo);
    setTexto('');
  };
  const aoEnviar = (e: FormEvent) => {
    e.preventDefault();
    mandar(texto);
  };

  return (
    <section aria-label="Simulador de WhatsApp" className="flex flex-col gap-3">
      <div className="rounded-2xl bg-white px-4 py-3 shadow-sm ring-1 ring-stone-200/70">
        <label htmlFor="persona" className="mb-1 block text-xs font-semibold uppercase tracking-wide text-stone-500">
          Você é o cliente
        </label>
        <select
          id="persona"
          value={indice}
          onChange={(e) => {
            setIndice(Number(e.target.value));
            enviar.reset();
          }}
          className="w-full rounded-lg border border-stone-300 bg-white px-2.5 py-2 text-sm focus:border-marca-600 focus:outline-none"
        >
          {PERSONAS.map((p, i) => (
            <option key={p.nome} value={i}>
              {p.nome} · {p.situacao}
            </option>
          ))}
        </select>
      </div>

      <div className="mx-auto w-full max-w-[360px] rounded-[2.8rem] bg-stone-900 p-2.5 shadow-2xl">
        <div className="flex h-[600px] flex-col overflow-hidden rounded-[2.2rem] bg-fundo-chat">
          <div aria-hidden className="relative flex items-center justify-between bg-marca-800 px-6 pb-1 pt-2.5 text-xs font-semibold text-white">
            <span>{formatarHora(new Date().toISOString())}</span>
            <span className="absolute left-1/2 top-1.5 h-5 w-24 -translate-x-1/2 rounded-full bg-stone-900" />
            <span className="flex items-center gap-1">
              <Signal className="size-3.5" />
              <Wifi className="size-3.5" />
              <BatteryFull className="size-4" />
            </span>
          </div>
          <header className="flex items-center gap-3 bg-marca-800 px-4 pb-3 pt-2 text-white">
            <span className="grid size-10 place-items-center rounded-full bg-white/15">
              <Wrench className="size-5" aria-hidden />
            </span>
            <div className="min-w-0">
              <p className="truncate font-semibold">{oficina?.nome ?? 'Oficina'}</p>
              <p className="text-xs text-white/80" aria-live="polite">
                {digitando.has(persona.telefone) ? 'digitando…' : 'online'}
              </p>
            </div>
          </header>

          <div ref={rolagem} className="flex-1 space-y-2 overflow-y-auto p-3" data-testid="mensagens-cliente">
            {lista.length === 0 && (
              <p className="mx-auto mt-6 max-w-[85%] rounded-lg bg-[#fff5c4] px-3 py-2 text-center text-xs text-stone-700">
                Mande uma mensagem ou toque numa sugestão abaixo.
              </p>
            )}
            {lista.map((m) => (
              <Bolha key={m.id} mensagem={m} minhas={['cliente']} tema="whatsapp" />
            ))}
          </div>

          <div className="flex flex-col items-start gap-1.5 px-3 pb-2">
            {SUGESTOES.map(({ texto: s, Icone }) => (
              <button
                key={s}
                type="button"
                onClick={() => mandar(s)}
                className="flex items-center gap-2 rounded-full border border-marca-200 bg-white px-3 py-1.5 text-[13px] text-marca-800 shadow-sm hover:bg-marca-50"
              >
                <Icone className="size-4" aria-hidden />
                {s}
              </button>
            ))}
          </div>

          <form onSubmit={aoEnviar} className="flex items-center gap-2 bg-[#f0f2f5] px-3 pb-5 pt-2.5">
            <input
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              placeholder="Mensagem"
              aria-label="Mensagem do cliente"
              maxLength={2000}
              className="min-w-0 flex-1 rounded-full bg-white px-4 py-2.5 text-sm shadow-sm outline-none focus:ring-2 focus:ring-marca-500"
            />
            <button
              type="submit"
              disabled={!texto.trim() || enviar.isPending}
              aria-label="Enviar"
              className="grid size-11 shrink-0 place-items-center rounded-full bg-marca-600 text-white shadow disabled:opacity-50"
            >
              <SendHorizontal className="size-5" aria-hidden />
            </button>
          </form>
        </div>
      </div>
      {enviar.isError && <p className="text-center text-xs text-red-700">{enviar.error.message}</p>}
    </section>
  );
}
