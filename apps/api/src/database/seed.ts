import { eq } from 'drizzle-orm';
import { dataLocal, instanteLocal, somarDias } from '../comum/tempo';
import type { Db } from './database';
import {
  clientes,
  oficinas,
  ordensServico,
  pecas,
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
      { oficinaId: oficina.id, nome: 'Troca de pastilhas de freio', descricao: 'Mão de obra para trocar as pastilhas dianteiras. Peças à parte.', precoCentavos: 26000, duracaoMin: 90 },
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

    // Estoque. A bomba do HB20 e a pastilha do Gol estão zeradas de propósito.
    const peca = (codigo: string, descricao: string, marca: string, aplicacao: string, quantidade: number, reais: number, localizacao: string) =>
      ({ oficinaId: oficina.id, codigo, descricao, marca, aplicacao, quantidade, precoCentavos: Math.round(reais * 100), localizacao });
    await tx.insert(pecas).values([
      peca('PST-ONX20', 'Pastilha de freio dianteira (jogo)', 'Cobreq', 'Chevrolet Onix 1.0 Turbo 2020+, Tracker 1.0 Turbo', 4, 189, 'Prateleira B2'),
      peca('PST-HB19', 'Pastilha de freio dianteira (jogo)', 'Cobreq', 'Hyundai HB20 1.0 2019+', 2, 165, 'Prateleira B2'),
      peca('PST-GOL16', 'Pastilha de freio dianteira (jogo)', 'Fras-le', 'VW Gol G5/G6 1.6, Voyage 1.6', 0, 149, 'Prateleira B2'),
      peca('DSC-ONX20', 'Disco de freio dianteiro (par)', 'Fremax', 'Chevrolet Onix 1.0 Turbo 2020+', 1, 420, 'Prateleira B3'),
      peca('FOL-ONX20', 'Filtro de óleo', 'Tecfil', 'Chevrolet Onix 1.0 Turbo 2020+', 6, 39, 'Prateleira A1'),
      peca('FOL-GOL16', 'Filtro de óleo', 'Mann', 'VW Gol 1.6, Voyage 1.6', 5, 35, 'Prateleira A1'),
      peca('FOL-HB19', 'Filtro de óleo', 'Tecfil', 'Hyundai HB20 1.0 2019+', 3, 37, 'Prateleira A1'),
      peca('OLE-5W30', 'Óleo sintético 5W30 (1 L)', 'Mobil', 'Motores flex que pedem 5W30', 24, 48, 'Prateleira A2'),
      peca('FAR-ONX20', 'Filtro de ar do motor', 'Tecfil', 'Chevrolet Onix 1.0 Turbo 2020+', 2, 52, 'Prateleira A3'),
      peca('FCB-ONX20', 'Filtro de cabine (ar-condicionado)', 'Tecfil', 'Chevrolet Onix 2020+', 3, 45, 'Prateleira A3'),
      peca('VEL-ONX20', 'Vela de ignição (jogo com 3)', 'NGK', 'Chevrolet Onix 1.0 Turbo 2020+', 2, 210, 'Prateleira A4'),
      peca('AMT-ONX20', 'Amortecedor dianteiro', 'Nakata', 'Chevrolet Onix 2020+', 2, 390, 'Prateleira C3'),
      peca('BMB-HB19', 'Bomba de combustível', 'Bosch', 'Hyundai HB20 1.0 2019+', 0, 680, 'Prateleira C1'),
      peca('EMB-GOL16', 'Kit de embreagem', 'Sachs', 'VW Gol 1.6, Voyage 1.6', 1, 890, 'Prateleira C2'),
    ]);

    const [gol, onix, hb20] = veiculoIds as [string, string, string];
    await tx.insert(ordensServico).values([
      { oficinaId: oficina.id, numero: 1042, veiculoId: gol, status: 'em_andamento', descricao: 'Troca do kit de embreagem e do óleo do câmbio.', valorCentavos: 185000, previsao: daquiADias(agora, 1, 17) },
      { oficinaId: oficina.id, numero: 1043, veiculoId: onix, status: 'aguardando_aprovacao', descricao: 'Revisão de 40 mil km + troca das pastilhas dianteiras.', valorCentavos: 68000, previsao: null },
      { oficinaId: oficina.id, numero: 1038, veiculoId: onix, status: 'entregue', descricao: 'Alinhamento e balanceamento.', valorCentavos: 15000, previsao: new Date(agora.getTime() - 20 * DIA) },
      { oficinaId: oficina.id, numero: 1044, veiculoId: hb20, status: 'aguardando_peca', descricao: 'Substituição da bomba de combustível (peça chega em 2 dias úteis).', valorCentavos: 92000, previsao: daquiADias(agora, 3, 16) },
    ]);
  });
}
