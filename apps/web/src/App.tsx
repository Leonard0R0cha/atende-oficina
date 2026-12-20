import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { Painel } from './features/painel/Painel';
import { ResumoOficina } from './features/oficina/ResumoOficina';
import { Simulador } from './features/simulador/Simulador';
import { chaves } from './api/chaves';
import { api } from './api/cliente';
import { useEventosOficina } from './api/eventos';

const REPO = import.meta.env.VITE_REPO_URL as string | undefined;

export function App() {
  const oficina = useQuery({ queryKey: chaves.oficina, queryFn: api.oficina });
  const { digitando, conexao } = useEventosOficina();
  const [selecionada, setSelecionada] = useState<string>();

  return (
    <div className="mx-auto max-w-[1400px] px-4 py-5">
      <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <img src="/icone.svg" alt="" className="size-10" />
          <div>
            <h1 className="text-xl font-bold tracking-tight">Atende Oficina</h1>
            <p className="text-sm text-stone-600">Assistente de WhatsApp com IA para oficinas mecânicas</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {oficina.data && (
            <span className={`rounded-full px-2.5 py-1 font-medium ${oficina.data.assistente === 'claude' ? 'bg-teal-700 text-white' : 'bg-stone-200 text-stone-700'}`}>
              {oficina.data.assistente === 'claude' ? 'IA: Claude (Anthropic)' : 'Modo simulado, sem IA'}
            </span>
          )}
          <span className="flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 ring-1 ring-stone-200">
            <span className={`size-2 rounded-full ${conexao === 'conectado' ? 'bg-emerald-500' : 'bg-amber-500'}`} />
            {conexao === 'conectado' ? 'Tempo real' : 'Conectando…'}
          </span>
          {REPO && (
            <a href={REPO} className="rounded-full bg-stone-900 px-2.5 py-1 font-medium text-white hover:bg-stone-700">
              Código no GitHub
            </a>
          )}
        </div>
      </header>

      <ol className="mb-5 grid gap-2 text-sm text-stone-700 sm:grid-cols-3">
        <li className="rounded-lg bg-white px-3 py-2 ring-1 ring-stone-200">
          <b>1.</b> No celular, escolha um cliente e pergunte do carro, de preço ou peça um horário.
        </li>
        <li className="rounded-lg bg-white px-3 py-2 ring-1 ring-stone-200">
          <b>2.</b> O assistente consulta as ordens de serviço e a agenda reais para responder.
        </li>
        <li className="rounded-lg bg-white px-3 py-2 ring-1 ring-stone-200">
          <b>3.</b> No painel, o atendente acompanha tudo ao vivo e pode assumir a conversa.
        </li>
      </ol>

      {oficina.isError && (
        <p role="alert" className="mb-4 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800 ring-1 ring-red-200">
          Não consegui falar com a API. Ela está rodando? ({oficina.error.message})
        </p>
      )}

      <main className="grid items-start gap-5 lg:grid-cols-[340px_minmax(0,1fr)_260px]">
        <Simulador oficina={oficina.data} digitando={digitando} aoAtivarConversa={setSelecionada} />
        <Painel selecionada={selecionada} aoSelecionar={setSelecionada} digitando={digitando} />
        <ResumoOficina />
      </main>
    </div>
  );
}
