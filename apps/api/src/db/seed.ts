import { eq } from 'drizzle-orm';
import { dataLocal, instanteLocal, somarDias } from '../oficina/horario';
import type { Db } from './database';
import {
  clientes,
  oficinas,
  ordensServico,
  servicos,
  veiculos,
} from './schema';

export const SLUG_DEMO = 'demo';

const DIA = 24 * 60 * 60 * 1000;
const daquiADias = (agora: Date, dias: number, hora: number) =>
  instanteLocal(somarDias(dataLocal(agora), dias), hora);

/** Dados fictícios para a demonstração. Não faz nada se a oficina demo já existir. */
export async function semearDemo(db: Db, agora = new Date()): Promise<void> {
  const existente = await db.query.oficinas.findFirst({
    where: eq(oficinas.slug, SLUG_DEMO),
  });
  if (existente) return;

  await db.transaction(async (tx) => {
    const [oficina] = await tx
      .insert(oficinas)
      .values({
        slug: SLUG_DEMO,
        nome: 'Auto Center Demonstração',
        telefone: '(35) 3421-0000',
        endereco: 'Av. Exemplo, 1000 - Centro, Pouso Alegre/MG',
        abreAs: 8,
        fechaAs: 18,
      })
      .returning();
    if (!oficina) throw new Error('Falha ao criar oficina demo');

    await tx.insert(servicos).values([
      { oficinaId: oficina.id, nome: 'Troca de óleo e filtro', descricao: 'Óleo sintético 5W30 (até 4 L) e filtro de óleo.', precoCentavos: 18900, duracaoMin: 60 },
      { oficinaId: oficina.id, nome: 'Alinhamento e balanceamento', descricao: 'Alinhamento computadorizado e balanceamento das 4 rodas.', precoCentavos: 15000, duracaoMin: 60 },
      { oficinaId: oficina.id, nome: 'Revisão completa', descricao: 'Checklist de 40 itens, troca de óleo e filtros. Peças extras à parte.', precoCentavos: 48000, duracaoMin: 180 },
      { oficinaId: oficina.id, nome: 'Diagnóstico eletrônico', descricao: 'Leitura de falhas com scanner e laudo.', precoCentavos: 12000, duracaoMin: 45 },
      { oficinaId: oficina.id, nome: 'Troca de pastilhas de freio', descricao: 'Mão de obra e pastilhas dianteiras de linha.', precoCentavos: 26000, duracaoMin: 90 },
      { oficinaId: oficina.id, nome: 'Higienização do ar-condicionado', descricao: 'Limpeza do sistema e troca do filtro de cabine.', precoCentavos: 14000, duracaoMin: 60 },
    ]);

    const pessoas = [
      { nome: 'João Silva', telefone: '5535999990001', placa: 'ABC1D23', modelo: 'VW Gol 1.6', ano: 2015 },
      { nome: 'Maria Souza', telefone: '5535999990002', placa: 'QWE4R56', modelo: 'Chevrolet Onix 1.0 Turbo', ano: 2020 },
      { nome: 'Carlos Pereira', telefone: '5535999990003', placa: 'RTY7U89', modelo: 'Hyundai HB20 1.0', ano: 2019 },
    ];

    const veiculoIds: string[] = [];
    for (const p of pessoas) {
      const [cliente] = await tx
        .insert(clientes)
        .values({ oficinaId: oficina.id, nome: p.nome, telefone: p.telefone })
        .returning();
      const [veiculo] = await tx
        .insert(veiculos)
        .values({ clienteId: cliente!.id, placa: p.placa, modelo: p.modelo, ano: p.ano })
        .returning();
      veiculoIds.push(veiculo!.id);
    }

    const [gol, onix, hb20] = veiculoIds as [string, string, string];
    await tx.insert(ordensServico).values([
      { oficinaId: oficina.id, numero: 1042, veiculoId: gol, status: 'em_andamento', descricao: 'Troca do kit de embreagem e do óleo do câmbio.', valorCentavos: 185000, previsao: daquiADias(agora, 1, 17) },
      { oficinaId: oficina.id, numero: 1043, veiculoId: onix, status: 'aguardando_aprovacao', descricao: 'Revisão de 40 mil km + troca das pastilhas dianteiras.', valorCentavos: 68000, previsao: null },
      { oficinaId: oficina.id, numero: 1038, veiculoId: onix, status: 'entregue', descricao: 'Alinhamento e balanceamento.', valorCentavos: 15000, previsao: new Date(agora.getTime() - 20 * DIA) },
      { oficinaId: oficina.id, numero: 1044, veiculoId: hb20, status: 'aguardando_peca', descricao: 'Substituição da bomba de combustível (peça chega em 2 dias úteis).', valorCentavos: 92000, previsao: daquiADias(agora, 3, 16) },
    ]);
  });
}
