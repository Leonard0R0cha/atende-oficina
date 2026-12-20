import type { Mensagem } from '../lib/api';
import { formatarHora } from '../lib/formato';

const ROTULO: Record<Mensagem['autor'], string | null> = {
  cliente: null,
  assistente: 'Assistente',
  atendente: 'Atendente',
  sistema: 'Sistema',
};

/**
 * Balão de mensagem. `minhas` diz quais autores ficam à direita:
 * no celular do cliente são as dele; no painel, as da oficina.
 */
export function Bolha({ mensagem, minhas, tema }: { mensagem: Mensagem; minhas: Mensagem['autor'][]; tema: 'whatsapp' | 'painel' }) {
  const direita = minhas.includes(mensagem.autor);
  const rotulo = ROTULO[mensagem.autor];
  const cor =
    tema === 'whatsapp'
      ? direita
        ? 'bg-[#d9fdd3]'
        : 'bg-white'
      : direita
        ? mensagem.autor === 'atendente'
          ? 'bg-amber-50 ring-1 ring-amber-200'
          : 'bg-teal-50 ring-1 ring-teal-100'
        : 'bg-white ring-1 ring-stone-200';

  return (
    <div className={`flex ${direita ? 'justify-end' : 'justify-start'}`}>
      <div className={`max-w-[85%] rounded-lg px-3 py-1.5 text-sm shadow-sm ${cor}`}>
        {rotulo && (tema === 'painel' || mensagem.autor === 'atendente') && (
          <p className={`text-[11px] font-semibold ${mensagem.autor === 'atendente' ? 'text-amber-700' : 'text-teal-700'}`}>{rotulo}</p>
        )}
        <p className="whitespace-pre-wrap break-words">{mensagem.texto}</p>
        <p className="mt-0.5 text-right text-[10px] text-stone-500">{formatarHora(mensagem.criadaEm)}</p>
      </div>
    </div>
  );
}
