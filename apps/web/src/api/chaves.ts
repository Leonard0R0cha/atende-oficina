/** Chaves de cache do TanStack Query. */
export const chaves = {
  oficina: ['oficina'] as const,
  conversas: ['conversas'] as const,
  mensagens: (conversaId: string) => ['mensagens', conversaId] as const,
  ordens: ['ordens'] as const,
  agendamentos: ['agendamentos'] as const,
};
