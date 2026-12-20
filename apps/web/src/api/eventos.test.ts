import { QueryClient } from '@tanstack/react-query';
import { chaves } from './chaves';
import type { Mensagem } from './tipos';
import { acrescentarMensagem } from './eventos';

const m = (id: string): Mensagem => ({ id, conversaId: 'c1', autor: 'cliente', texto: id, criadaEm: '2026-12-21T12:00:00Z' });

describe('acrescentarMensagem', () => {
  it('acrescenta mensagem nova e ignora a que já veio pelo fetch', () => {
    const cliente = new QueryClient();
    cliente.setQueryData(chaves.mensagens('c1'), [m('a')]);
    acrescentarMensagem(cliente, m('b'));
    acrescentarMensagem(cliente, m('b'));
    expect(cliente.getQueryData<Mensagem[]>(chaves.mensagens('c1'))?.map((x) => x.id)).toEqual(['a', 'b']);
  });

  it('não cria cache para conversa que ninguém abriu', () => {
    const cliente = new QueryClient();
    acrescentarMensagem(cliente, m('a'));
    expect(cliente.getQueryData(chaves.mensagens('c1'))).toBeUndefined();
  });
});
