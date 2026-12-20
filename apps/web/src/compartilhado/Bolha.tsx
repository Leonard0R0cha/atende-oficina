import type { Mensagem } from '../api/tipos';
import { formatarHora } from './formato';

const ROTULO: Record<Mensagem['autor'], { texto: string; cor: string } | null> = {
  cliente: null,
  assistente: { texto: 'Assistente', cor: 'bg-marca-100 text-marca-800' },
  atendente: { texto: 'Atendente', cor: 'bg-amber-100 text-amber-800' },
  sistema: { texto: 'Sistema', cor: 'bg-stone-200 text-stone-700' },
};

/**
 * Balão de mensagem. `minhas` diz quais autores ficam à direita:
 * no celular do cliente são as dele; no painel, as da oficina.
 */
export function Bolha({ mensagem, minhas, tema }: { mensagem: Mensagem; minhas: Mensagem['autor'][]; tema: 'whatsapp' | 'painel' }) {
  const direita = minhas.includes(mensagem.autor);
  const rotulo = ROTULO[mensagem.autor];
  const mostrarRotulo = rotulo && (tema === 'painel' || mensagem.autor === 'atendente');
  const cor = direita ? (mensagem.autor === 'atendente' && tema === 'painel' ? 'bg-amber-50' : 'bg-zap') : 'bg-white';
  const tamanho = tema === 'painel' ? 'max-w-[75%] px-3.5 py-2 text-[15px]' : 'max-w-[85%] px-3 py-1.5 text-sm';

  return (
    <div className={`flex ${direita ? 'justify-end' : 'justify-start'}`}>
      <div className={`rounded-xl shadow-sm ${tamanho} ${cor} ${direita ? 'rounded-tr-sm' : 'rounded-tl-sm'}`}>
        {mostrarRotulo && <span className={`mb-1 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${rotulo.cor}`}>{rotulo.texto}</span>}
        <p className="whitespace-pre-wrap break-words leading-snug">{mensagem.texto}</p>
        <p className="mt-0.5 text-right text-[10px] text-stone-500">{formatarHora(mensagem.criadaEm)}</p>
      </div>
    </div>
  );
}
