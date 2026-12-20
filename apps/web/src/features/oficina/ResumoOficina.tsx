import { useQuery } from '@tanstack/react-query';
import { chaves } from '../../api/chaves';
import { api } from '../../api/cliente';
import type { StatusOrdem } from '../../api/tipos';
import { formatarDiaHora, formatarReais } from '../../compartilhado/formato';

const STATUS: Record<StatusOrdem, { rotulo: string; cor: string }> = {
  aguardando_aprovacao: { rotulo: 'Aguardando aprovação', cor: 'bg-violet-100 text-violet-800' },
  em_andamento: { rotulo: 'Em andamento', cor: 'bg-sky-100 text-sky-800' },
  aguardando_peca: { rotulo: 'Aguardando peça', cor: 'bg-orange-100 text-orange-800' },
  pronto: { rotulo: 'Pronto', cor: 'bg-emerald-100 text-emerald-800' },
  entregue: { rotulo: 'Entregue', cor: 'bg-stone-200 text-stone-700' },
};

/** O que o assistente consulta: ordens de serviço e agenda da oficina. */
export function ResumoOficina() {
  const ordens = useQuery({ queryKey: chaves.ordens, queryFn: api.ordens });
  const agenda = useQuery({ queryKey: chaves.agendamentos, queryFn: api.agendamentos });

  return (
    <aside className="flex flex-col gap-4">
      <section className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold">Ordens de serviço</h2>
        <ul className="space-y-2">
          {ordens.data?.map((o) => (
            <li key={o.id} className="rounded-md border border-stone-100 p-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">OS #{o.numero}</span>
                <span className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${STATUS[o.status].cor}`}>{STATUS[o.status].rotulo}</span>
              </div>
              <p className="mt-1 text-stone-700">
                {o.veiculo.modelo} · {o.veiculo.placa}
              </p>
              <p className="text-stone-500">
                {o.veiculo.cliente.nome} · {formatarReais(o.valorCentavos)}
              </p>
            </li>
          ))}
        </ul>
      </section>

      <section className="rounded-xl border border-stone-200 bg-white p-3 shadow-sm">
        <h2 className="mb-2 text-sm font-semibold">Próximos agendamentos</h2>
        {agenda.data?.length === 0 && <p className="text-xs text-stone-500">Nenhum ainda. Peça um agendamento pelo celular.</p>}
        <ul className="space-y-1.5" aria-label="Agendamentos">
          {agenda.data?.map((a) => (
            <li key={a.id} className="text-xs">
              <p className="font-medium capitalize">{formatarDiaHora(a.inicio)}</p>
              <p className="text-stone-600">
                {a.servico} · {a.cliente}
              </p>
            </li>
          ))}
        </ul>
      </section>
    </aside>
  );
}
