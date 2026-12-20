import type { Conversa } from '../../api/tipos';

export function SeloModo({ modo }: { modo: Conversa['modo'] }) {
  return modo === 'bot' ? (
    <span className="shrink-0 rounded-full bg-marca-100 px-2 py-0.5 text-[11px] font-medium text-marca-800">Assistente</span>
  ) : (
    <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">Atendente</span>
  );
}
