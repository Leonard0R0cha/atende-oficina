import { Bot, Code2, Warehouse, Wrench } from 'lucide-react';
import type { EstadoConexao } from '../api/eventos';
import type { Oficina } from '../api/tipos';

const CONEXAO: Record<EstadoConexao, { texto: string; cor: string }> = {
  conectado: { texto: 'Conectado ao vivo', cor: 'bg-emerald-500' },
  conectando: { texto: 'Conectando…', cor: 'bg-amber-500' },
  reconectando: { texto: 'Reconectando…', cor: 'bg-amber-500' },
};

function Divisor() {
  return <span aria-hidden className="hidden h-10 w-px bg-stone-200 lg:block" />;
}

export function Cabecalho({ oficina, conexao, repo }: { oficina?: Oficina; conexao: EstadoConexao; repo?: string }) {
  const comIa = oficina?.assistente === 'claude';
  return (
    <header className="relative overflow-hidden border-b border-stone-200 bg-white">
      <span aria-hidden className="absolute inset-y-0 left-0 w-28 bg-marca-800 [clip-path:polygon(0_0,100%_0,55%_100%,0_100%)]" />
      <div className="relative mx-auto flex max-w-[1680px] flex-wrap items-center gap-x-8 gap-y-3 px-5 py-4">
        <div className="flex items-center gap-4">
          <span className="grid size-14 place-items-center rounded-2xl bg-marca-700 text-white shadow-md ring-4 ring-white">
            <Wrench className="size-7" aria-hidden />
          </span>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-stone-900">Atende Oficina</h1>
            <p className="text-sm text-stone-600">Assistente de WhatsApp com IA para oficinas mecânicas</p>
          </div>
        </div>

        <Divisor />
        <div className="flex items-center gap-2.5" aria-live="polite">
          <span className={`size-2.5 rounded-full ${CONEXAO[conexao].cor}`} />
          <div>
            <p className="text-sm font-semibold">{CONEXAO[conexao].texto}</p>
            <p className="text-xs text-stone-500">Painel atualiza em tempo real</p>
          </div>
        </div>

        {oficina && (
          <>
            <Divisor />
            <div className="flex items-center gap-2.5">
              <Bot className="size-7 text-stone-700" aria-hidden />
              <div>
                <p className="text-sm font-semibold">{comIa ? 'IA ativa' : 'Assistente simulado'}</p>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${comIa ? 'bg-marca-100 text-marca-800' : 'bg-stone-200 text-stone-700'}`}>
                  {comIa ? 'Claude (Anthropic)' : 'Sem chave de API'}
                </span>
              </div>
            </div>

            <Divisor />
            <div className="flex items-center gap-2.5">
              <Warehouse className="size-7 text-stone-700" aria-hidden />
              <div>
                <p className="text-sm font-semibold">{oficina.nome}</p>
                <p className="text-xs text-stone-500">{oficina.endereco}</p>
              </div>
            </div>
          </>
        )}

        {repo && (
          <a
            href={repo}
            className="ml-auto flex items-center gap-2 rounded-full bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700"
          >
            <Code2 className="size-4" aria-hidden /> Código no GitHub
          </a>
        )}
      </div>
    </header>
  );
}
