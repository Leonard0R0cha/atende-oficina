import { useMutation, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Minus, Plus, Send, X } from 'lucide-react';
import { useState } from 'react';
import { chaves } from '../../api/chaves';
import { api } from '../../api/cliente';
import type { ItemPedido, OrcamentoEnviado, Rascunho } from '../../api/tipos';
import { formatarReais } from '../../compartilhado/formato';

const paraPedido = (r: Rascunho): ItemPedido[] => r.itens.map(({ tipo, id, quantidade }) => ({ tipo, id, quantidade }));

/**
 * Rascunho montado pelo assistente. A pessoa ajusta as quantidades (a API
 * recalcula preço e estoque) e decide se envia ao cliente.
 */
export function CartaoOrcamento({
  rascunho,
  aoMudar,
  aoEnviar,
}: {
  rascunho: Rascunho;
  aoMudar: (r: Rascunho) => void;
  aoEnviar: (r: OrcamentoEnviado) => void;
}) {
  const cliente = useQueryClient();
  const [observacao, setObservacao] = useState('');

  const recalcular = useMutation({
    mutationFn: (itens: ItemPedido[]) => api.recalcularOrcamento({ ordemId: rascunho.ordem?.id, itens }),
    onSuccess: aoMudar,
  });
  const enviar = useMutation({
    mutationFn: () => api.enviarOrcamento({ ordemId: rascunho.ordem!.id, itens: paraPedido(rascunho), observacao: observacao.trim() || undefined }),
    onSuccess: (r) => {
      void cliente.invalidateQueries({ queryKey: chaves.ordens });
      void cliente.invalidateQueries({ queryKey: chaves.conversas });
      aoEnviar(r);
    },
  });

  const alterar = (id: string, delta: number) =>
    recalcular.mutate(
      paraPedido(rascunho)
        .map((i) => (i.id === id ? { ...i, quantidade: i.quantidade + delta } : i))
        .filter((i) => i.quantidade > 0),
    );
  const ocupado = recalcular.isPending || enviar.isPending;

  return (
    <section aria-label="Rascunho de orçamento" className="rounded-2xl border border-marca-200 bg-marca-50/60 p-4">
      <header className="mb-3">
        <p className="text-xs font-semibold uppercase tracking-wide text-marca-700">Rascunho de orçamento</p>
        {rascunho.ordem ? (
          <p className="text-sm font-semibold">
            OS #{rascunho.ordem.numero} · {rascunho.ordem.veiculo} · {rascunho.ordem.cliente}
          </p>
        ) : (
          <p className="text-sm text-stone-600">Sem OS vinculada</p>
        )}
      </header>

      <ul className="space-y-2">
        {rascunho.itens.map((item) => (
          <li key={item.id} className="flex items-center gap-2 rounded-xl bg-white px-3 py-2 text-sm shadow-sm">
            <div className="min-w-0 flex-1">
              <p className="font-medium leading-snug">{item.descricao}</p>
              <p className="text-xs text-stone-500">
                {item.tipo === 'servico' ? 'Mão de obra' : `Peça · ${item.emEstoque ?? 0} em estoque`} · {formatarReais(item.precoUnitarioCentavos)} cada
              </p>
            </div>
            <div className="flex items-center gap-1">
              <button type="button" disabled={ocupado} onClick={() => alterar(item.id, -1)} aria-label={`Diminuir ${item.descricao}`} className="grid size-7 place-items-center rounded-full bg-stone-100 hover:bg-stone-200 disabled:opacity-50">
                {item.quantidade === 1 ? <X className="size-3.5" aria-hidden /> : <Minus className="size-3.5" aria-hidden />}
              </button>
              <span className="w-5 text-center font-semibold" aria-label="quantidade">{item.quantidade}</span>
              <button type="button" disabled={ocupado} onClick={() => alterar(item.id, 1)} aria-label={`Aumentar ${item.descricao}`} className="grid size-7 place-items-center rounded-full bg-stone-100 hover:bg-stone-200 disabled:opacity-50">
                <Plus className="size-3.5" aria-hidden />
              </button>
            </div>
            <span className="w-24 text-right font-semibold">{formatarReais(item.subtotalCentavos)}</span>
          </li>
        ))}
      </ul>

      {rascunho.avisos.length > 0 && (
        <ul className="mt-3 space-y-1 rounded-xl bg-amber-50 px-3 py-2 text-xs text-amber-900 ring-1 ring-amber-200">
          {rascunho.avisos.map((a) => (
            <li key={a} className="flex gap-1.5">
              <AlertTriangle className="mt-0.5 size-3.5 shrink-0" aria-hidden /> {a}
            </li>
          ))}
        </ul>
      )}

      <p className="mt-3 flex items-center justify-between text-base font-bold">
        <span>Total</span>
        <span data-testid="total-orcamento">{formatarReais(rascunho.totalCentavos)}</span>
      </p>

      <textarea
        value={observacao}
        onChange={(e) => setObservacao(e.target.value)}
        rows={2}
        maxLength={500}
        placeholder="Observação para o cliente (opcional)"
        aria-label="Observação do orçamento"
        className="mt-3 w-full resize-none rounded-xl border border-stone-200 bg-white px-3 py-2 text-sm outline-none focus:border-marca-600"
      />

      <button
        type="button"
        onClick={() => enviar.mutate()}
        disabled={!rascunho.ordem || rascunho.itens.length === 0 || ocupado}
        className="mt-2 flex w-full items-center justify-center gap-2 rounded-full bg-marca-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-marca-800 disabled:opacity-50"
      >
        <Send className="size-4" aria-hidden /> Enviar ao cliente pelo WhatsApp
      </button>
      {(recalcular.error ?? enviar.error) && (
        <p role="alert" className="mt-2 text-xs text-red-700">{(recalcular.error ?? enviar.error)!.message}</p>
      )}
    </section>
  );
}
