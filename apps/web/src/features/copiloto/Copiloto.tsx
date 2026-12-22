import { useMutation } from '@tanstack/react-query';
import { SendHorizontal, Sparkles, X } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { api } from '../../api/cliente';
import type { MensagemCopiloto, Oficina, Rascunho } from '../../api/tipos';
import { formatarReais } from '../../compartilhado/formato';
import { useRolarParaFim } from '../../compartilhado/useRolarParaFim';
import { CartaoOrcamento } from './CartaoOrcamento';

const SUGESTOES = [
  'Tem pastilha de freio do Onix?',
  'Orçamento da OS 1043: pastilha dianteira gasta e disco empenado',
  'Situação da OS 1044',
  'Tem filtro de óleo do Gol?',
];

/** Assistente interno da equipe: estoque, ordens de serviço e rascunho de orçamento. */
export function Copiloto({ oficina, aoEnviarOrcamento }: { oficina?: Oficina; aoEnviarOrcamento: (conversaId: string) => void }) {
  const [aberto, setAberto] = useState(false);
  const [mensagens, setMensagens] = useState<MensagemCopiloto[]>([]);
  const [texto, setTexto] = useState('');
  const [rascunho, setRascunho] = useState<Rascunho | null>(null);
  const rolagem = useRolarParaFim<HTMLDivElement>(mensagens.length + (rascunho ? 1 : 0));

  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (e: KeyboardEvent) => e.key === 'Escape' && setAberto(false);
    window.addEventListener('keydown', aoTeclar);
    return () => window.removeEventListener('keydown', aoTeclar);
  }, [aberto]);

  const perguntar = useMutation({
    mutationFn: (historico: MensagemCopiloto[]) => api.copiloto(historico.slice(-20)),
    onSuccess: (r) => {
      setMensagens((atual) => [...atual, { papel: 'assistente', texto: r.texto }]);
      if (r.rascunho) setRascunho(r.rascunho);
    },
  });

  const mandar = (t: string) => {
    const limpo = t.trim();
    if (!limpo || perguntar.isPending) return;
    const historico: MensagemCopiloto[] = [...mensagens, { papel: 'equipe', texto: limpo }];
    setMensagens(historico);
    setTexto('');
    perguntar.mutate(historico);
  };
  const aoEnviar = (e: FormEvent) => {
    e.preventDefault();
    mandar(texto);
  };

  const comIa = oficina?.assistente === 'claude';

  return (
    <>
      <button
        type="button"
        onClick={() => setAberto(true)}
        className="fixed bottom-6 right-6 z-30 flex items-center gap-2 rounded-full bg-marca-800 px-5 py-3 font-semibold text-white shadow-xl ring-4 ring-white hover:bg-marca-900"
      >
        <Sparkles className="size-5" aria-hidden /> Perguntar à IA
      </button>

      {aberto && (
        <div className="fixed inset-0 z-40 flex justify-end">
          <div aria-hidden onClick={() => setAberto(false)} className="absolute inset-0 bg-stone-900/25" />
          <aside role="dialog" aria-modal="true" aria-label="Assistente da oficina" className="relative flex h-full w-full max-w-[460px] flex-col bg-white shadow-2xl">
            <header className="flex items-center gap-3 border-b border-stone-100 px-5 py-4">
              <span className="grid size-11 place-items-center rounded-2xl bg-marca-700 text-white">
                <Sparkles className="size-5" aria-hidden />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-2 font-bold">
                  Assistente da oficina
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${comIa ? 'bg-marca-100 text-marca-800' : 'bg-stone-200 text-stone-700'}`}>
                    {comIa ? 'IA' : 'simulado'}
                  </span>
                </p>
                <p className="text-sm text-stone-500">Estoque, ordens de serviço e orçamentos</p>
              </div>
              <button type="button" onClick={() => setAberto(false)} aria-label="Fechar" className="grid size-9 place-items-center rounded-full hover:bg-stone-100">
                <X className="size-5" aria-hidden />
              </button>
            </header>

            <div ref={rolagem} className="flex-1 space-y-3 overflow-y-auto bg-stone-50 px-5 py-4" data-testid="mensagens-copiloto">
              {mensagens.length === 0 && (
                <div className="space-y-3">
                  <p className="text-sm text-stone-600">
                    Pergunte de uma peça, veja como está uma OS ou descreva o problema do carro para eu montar o orçamento. Você revisa antes de enviar ao cliente.
                  </p>
                  <div className="flex flex-col items-start gap-2">
                    {SUGESTOES.map((s) => (
                      <button key={s} type="button" onClick={() => mandar(s)} className="rounded-full border border-marca-200 bg-white px-3 py-1.5 text-left text-[13px] text-marca-800 shadow-sm hover:bg-marca-50">
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {mensagens.map((m, i) => (
                <div key={i} className={`flex ${m.papel === 'equipe' ? 'justify-end' : 'justify-start'}`}>
                  <p className={`max-w-[85%] whitespace-pre-wrap rounded-xl px-3.5 py-2 text-sm shadow-sm ${m.papel === 'equipe' ? 'rounded-tr-sm bg-marca-700 text-white' : 'rounded-tl-sm bg-white'}`}>
                    {m.texto}
                  </p>
                </div>
              ))}
              {perguntar.isPending && <p className="text-sm italic text-stone-500">consultando o sistema…</p>}
              {perguntar.isError && <p role="alert" className="text-sm text-red-700">{perguntar.error.message}</p>}

              {rascunho && (
                <CartaoOrcamento
                  key={rascunho.ordem?.id ?? 'sem-os'}
                  rascunho={rascunho}
                  aoMudar={setRascunho}
                  aoEnviar={(r) => {
                    setMensagens((atual) => [
                      ...atual,
                      { papel: 'assistente', texto: `Orçamento de ${formatarReais(r.orcamento.totalCentavos)} enviado para ${rascunho.ordem?.cliente} no WhatsApp. A OS ficou aguardando aprovação.` },
                    ]);
                    setRascunho(null);
                    aoEnviarOrcamento(r.conversaId);
                  }}
                />
              )}
            </div>

            <form onSubmit={aoEnviar} className="flex items-center gap-2 border-t border-stone-100 px-4 py-3">
              <input
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder="Pergunte de peças, OS ou peça um orçamento"
                aria-label="Pergunta para o assistente"
                maxLength={2000}
                autoFocus
                className="min-w-0 flex-1 rounded-full border border-stone-200 px-4 py-2.5 text-sm outline-none focus:border-marca-600"
              />
              <button type="submit" aria-label="Perguntar" disabled={!texto.trim() || perguntar.isPending} className="grid size-11 shrink-0 place-items-center rounded-full bg-marca-600 text-white shadow disabled:opacity-40">
                <SendHorizontal className="size-5" aria-hidden />
              </button>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
