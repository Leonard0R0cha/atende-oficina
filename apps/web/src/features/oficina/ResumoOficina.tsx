import { useQuery } from '@tanstack/react-query';
import { CalendarDays, Car, ClipboardList } from 'lucide-react';
import { chaves } from '../../api/chaves';
import { api } from '../../api/cliente';
import type { StatusOrdem } from '../../api/tipos';
import { formatarReais, partesDaData } from '../../compartilhado/formato';

const STATUS: Record<StatusOrdem, { rotulo: string; cor: string; icone: string }> = {
  aguardando_aprovacao: { rotulo: 'Aguardando aprovação', cor: 'bg-violet-100 text-violet-800', icone: 'bg-violet-50 text-violet-600' },
  em_andamento: { rotulo: 'Em andamento', cor: 'bg-sky-100 text-sky-800', icone: 'bg-sky-50 text-sky-600' },
  aguardando_peca: { rotulo: 'Aguardando peça', cor: 'bg-orange-100 text-orange-800', icone: 'bg-orange-50 text-orange-600' },
  pronto: { rotulo: 'Pronto', cor: 'bg-emerald-100 text-emerald-800', icone: 'bg-emerald-50 text-emerald-600' },
  entregue: { rotulo: 'Entregue', cor: 'bg-stone-200 text-stone-700', icone: 'bg-stone-100 text-stone-500' },
};

function Cartao({ titulo, Icone, children }: { titulo: string; Icone: typeof Car; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-stone-200/70">
      <h2 className="mb-3 flex items-center gap-2 text-lg font-bold">
        <Icone className="size-5 text-marca-700" aria-hidden /> {titulo}
      </h2>
      {children}
    </section>
  );
}

/** O que o assistente consulta: ordens de serviço e agenda da oficina. */
export function ResumoOficina() {
  const ordens = useQuery({ queryKey: chaves.ordens, queryFn: api.ordens });
  const agenda = useQuery({ queryKey: chaves.agendamentos, queryFn: api.agendamentos });

  return (
    <aside className="flex flex-col gap-5">
      <Cartao titulo="Ordens de serviço" Icone={ClipboardList}>
        <ul className="space-y-2.5">
          {ordens.data?.map((o) => (
            <li key={o.id} className="flex items-center gap-3 rounded-xl border border-stone-100 p-3">
              <span className={`grid size-12 shrink-0 place-items-center rounded-xl ${STATUS[o.status].icone}`}>
                <Car className="size-6" aria-hidden />
              </span>
              <div className="min-w-0 flex-1 text-sm">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-bold">OS #{o.numero}</span>
                  <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${STATUS[o.status].cor}`}>{STATUS[o.status].rotulo}</span>
                </div>
                <p className="truncate text-stone-700">
                  {o.veiculo.modelo} · {o.veiculo.placa}
                </p>
                <p className="truncate text-stone-500">
                  {o.veiculo.cliente.nome} · {formatarReais(o.valorCentavos)}
                </p>
              </div>
            </li>
          ))}
        </ul>
      </Cartao>

      <Cartao titulo="Próximos agendamentos" Icone={CalendarDays}>
        {agenda.data?.length === 0 && <p className="text-sm text-stone-500">Nenhum ainda. Peça um agendamento pelo celular.</p>}
        <ul className="space-y-2.5" aria-label="Agendamentos">
          {agenda.data?.map((a) => {
            const d = partesDaData(a.inicio);
            return (
              <li key={a.id} className="flex items-center gap-3">
                <span className="grid w-16 shrink-0 rounded-xl bg-marca-50 py-1.5 text-center text-xs leading-tight text-marca-800">
                  <span className="font-semibold">{d.semana}</span>
                  <span>{d.dia}</span>
                  <span className="font-semibold">{d.hora}</span>
                </span>
                <Car className="size-5 shrink-0 text-stone-500" aria-hidden />
                <span className="min-w-0 text-sm">
                  <span className="block truncate font-semibold">{a.cliente}</span>
                  <span className="block truncate text-stone-500">{a.servico}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </Cartao>
    </aside>
  );
}
