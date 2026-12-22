import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { chaves } from './api/chaves';
import { api } from './api/cliente';
import { useEventosOficina } from './api/eventos';
import { Copiloto } from './features/copiloto/Copiloto';
import { ResumoOficina } from './features/oficina/ResumoOficina';
import { Painel } from './features/painel/Painel';
import { Simulador } from './features/simulador/Simulador';
import { Cabecalho } from './layout/Cabecalho';
import { Passos } from './layout/Passos';
import { Rodape } from './layout/Rodape';

const REPO = import.meta.env.VITE_REPO_URL as string | undefined;

export function App() {
  const oficina = useQuery({ queryKey: chaves.oficina, queryFn: api.oficina });
  const { digitando, conexao } = useEventosOficina();
  const [selecionada, setSelecionada] = useState<string>();

  return (
    <div className="flex min-h-screen flex-col">
      <Cabecalho oficina={oficina.data} conexao={conexao} repo={REPO} />

      <div className="mx-auto w-full max-w-[1680px] flex-1 space-y-5 px-5 py-5">
        <Passos />

        {oficina.isError && (
          <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-800 ring-1 ring-red-200">
            Não consegui falar com a API. Ela está rodando? ({oficina.error.message})
          </p>
        )}

        <main className="grid items-start gap-5 xl:grid-cols-[360px_minmax(0,1fr)_380px]">
          <Simulador oficina={oficina.data} digitando={digitando} aoAtivarConversa={setSelecionada} />
          <Painel selecionada={selecionada} aoSelecionar={setSelecionada} digitando={digitando} />
          <ResumoOficina />
        </main>
      </div>

      <Rodape repo={REPO} />
      <Copiloto oficina={oficina.data} aoEnviarOrcamento={setSelecionada} />
    </div>
  );
}
