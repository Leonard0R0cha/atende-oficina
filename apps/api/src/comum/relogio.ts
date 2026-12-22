/** Fonte da hora atual, injetável para os testes fixarem o "agora". */
export type Relogio = () => Date;
export const RELOGIO = Symbol('RELOGIO');
