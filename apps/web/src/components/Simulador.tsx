import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { api, chaves, type Oficina } from '../lib/api';
import { Bolha } from './Bolha';
import { useRolarParaFim } from './useRolarParaFim';

export interface Persona {
  nome: string;
  telefone: string;
  situacao: string;
}

function telefoneNovo(): string {
  const salvo = localStorage.getItem('telefone-cliente-novo');
  if (salvo) return salvo;
  const t = `55119${String(Math.floor(Math.random() * 1e8)).padStart(8, '0')}`;
  localStorage.setItem('telefone-cliente-novo', t);
  return t;
}

export const PERSONAS: Persona[] = [
  { nome: 'João Silva', telefone: '5535999990001', situacao: 'Gol com embreagem em andamento' },
  { nome: 'Maria Souza', telefone: '5535999990002', situacao: 'Orçamento esperando aprovação' },
  { nome: 'Carlos Pereira', telefone: '5535999990003', situacao: 'HB20 aguardando peça' },
  { nome: 'Cliente novo', telefone: '', situacao: 'Sem cadastro na oficina' },
];

const SUGESTOES = [
  'Meu carro já ficou pronto?',
  'Quanto custa a troca de óleo?',
  'Quero agendar um alinhamento',
  'Quero falar com um atendente',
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
      <div>
        <label htmlFor="persona" className="mb-1 block text-xs font-medium text-stone-600">
          Você é o cliente:
        </label>
        <select
          id="persona"
          value={indice}
          onChange={(e) => {
            setIndice(Number(e.target.value));
            enviar.reset();
          }}
          className="w-full rounded-md border border-stone-300 bg-white px-2 py-1.5 text-sm"
        >
          {PERSONAS.map((p, i) => (
            <option key={p.nome} value={i}>
              {p.nome} · {p.situacao}
            </option>
          ))}
        </select>
      </div>

      <div className="mx-auto flex h-[560px] w-full max-w-[340px] flex-col overflow-hidden rounded-[2rem] border-[10px] border-stone-900 bg-[#efeae2] shadow-xl">
        <header className="flex items-center gap-2 bg-[#075e54] px-3 py-2.5 text-white">
          <div className="grid size-8 place-items-center rounded-full bg-white/20 text-sm font-bold">AC</div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">{oficina?.nome ?? 'Oficina'}</p>
            <p className="text-[11px] text-white/80" aria-live="polite">
              {digitando.has(persona.telefone) ? 'digitando…' : 'online'}
            </p>
          </div>
        </header>

        <div ref={rolagem} className="flex-1 space-y-1.5 overflow-y-auto p-3" data-testid="mensagens-cliente">
          {lista.length === 0 && (
            <p className="mx-auto mt-6 max-w-[85%] rounded-md bg-[#fff5c4] px-3 py-2 text-center text-xs text-stone-700">
              Mande uma mensagem ou toque numa sugestão abaixo.
            </p>
          )}
          {lista.map((m) => (
            <Bolha key={m.id} mensagem={m} minhas={['cliente']} tema="whatsapp" />
          ))}
        </div>

        <div className="flex flex-wrap gap-1.5 px-2 pb-1.5">
          {SUGESTOES.map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => mandar(s)}
              className="rounded-full border border-[#075e54]/30 bg-white px-2.5 py-1 text-[11px] text-[#075e54] hover:bg-[#e7f5f2]"
            >
              {s}
            </button>
          ))}
        </div>

        <form onSubmit={aoEnviar} className="flex gap-2 bg-[#f0f2f5] p-2">
          <input
            value={texto}
            onChange={(e) => setTexto(e.target.value)}
            placeholder="Mensagem"
            aria-label="Mensagem do cliente"
            maxLength={2000}
            className="min-w-0 flex-1 rounded-full bg-white px-3 py-2 text-sm outline-none focus:ring-2 focus:ring-[#25d366]"
          />
          <button
            type="submit"
            disabled={!texto.trim() || enviar.isPending}
            aria-label="Enviar"
            className="grid size-9 place-items-center rounded-full bg-[#25d366] text-white disabled:opacity-50"
          >
            <svg viewBox="0 0 24 24" className="size-5" fill="currentColor" aria-hidden>
              <path d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z" />
            </svg>
          </button>
        </form>
      </div>
      {enviar.isError && <p className="text-center text-xs text-red-700">{enviar.error.message}</p>}
    </section>
  );
}
