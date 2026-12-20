import { UserRound } from 'lucide-react';
import { iniciais } from './formato';

/** Círculo com as iniciais do contato; sem nome salvo, mostra um ícone. */
export function Avatar({ nome, ativo = false, tamanho = 'md' }: { nome: string | null; ativo?: boolean; tamanho?: 'md' | 'lg' }) {
  const medida = tamanho === 'lg' ? 'size-11 text-sm' : 'size-10 text-xs';
  const cor = ativo ? 'bg-marca-700 text-white' : 'bg-stone-200 text-stone-700';
  return (
    <span aria-hidden className={`grid shrink-0 place-items-center rounded-full font-semibold ${medida} ${cor}`}>
      {nome ? iniciais(nome) : <UserRound className="size-5" />}
    </span>
  );
}
