import type { Conversa } from '../../api/tipos';

export function SeloModo({ modo }: { modo: Conversa['modo'] }) {
  return modo === 'bot' ? (
    <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-medium text-teal-800">Assistente</span>
  ) : (
    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800">Humano</span>
  );
}
