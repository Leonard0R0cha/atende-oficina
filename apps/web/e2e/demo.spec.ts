import { expect, test } from '@playwright/test';

test('cliente pergunta preço, agenda pelo WhatsApp e o atendente assume', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('Conectado ao vivo')).toBeVisible();

  const celular = page.getByTestId('mensagens-cliente');
  const painel = page.getByLabel('Painel da oficina');

  // Pergunta de preço pela sugestão
  await page.getByRole('button', { name: 'Quanto custa a troca de óleo?' }).click();
  await expect(celular).toContainText('Troca de óleo e filtro: R$ 189,00');
  await expect(painel.getByRole('list', { name: 'Lista de conversas' })).toContainText('João Silva');

  // Agendamento pelos menus
  const campo = page.getByLabel('Mensagem do cliente');
  for (const [texto, esperado] of [
    ['quero agendar', 'Qual serviço você quer agendar?'],
    ['6', 'Qual horário fica melhor?'],
    ['1', 'Agendado: Troca de óleo e filtro para João Silva'],
  ] as const) {
    await campo.fill(texto);
    await campo.press('Enter');
    await expect(celular).toContainText(esperado);
  }
  const agenda = page.getByRole('list', { name: 'Agendamentos' });
  await expect(agenda).toContainText('João Silva');
  await expect(agenda).toContainText('Troca de óleo e filtro');

  // Atendente assume e responde; a resposta chega no celular
  await painel.getByRole('button', { name: 'Assumir conversa' }).click();
  await expect(painel.getByRole('button', { name: 'Devolver ao assistente' })).toBeVisible();
  await painel.getByLabel('Resposta do atendente').fill('Oi João, aqui é o Pedro. Te esperamos!');
  await painel.getByRole('button', { name: 'Enviar' }).click();
  await expect(celular).toContainText('Oi João, aqui é o Pedro. Te esperamos!');
});

test('mecânico pede orçamento ao assistente interno e o cliente recebe no WhatsApp', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Perguntar à IA' }).click();
  const assistente = page.getByRole('dialog', { name: 'Assistente da oficina' });

  await assistente.getByRole('button', { name: 'Orçamento da OS 1043: pastilha dianteira gasta e disco empenado' }).click();
  const cartao = assistente.getByRole('region', { name: 'Rascunho de orçamento' });
  await expect(cartao).toContainText('OS #1043');
  await expect(cartao.getByTestId('total-orcamento')).toContainText('869,00');

  await cartao.getByRole('button', { name: 'Enviar ao cliente pelo WhatsApp' }).click();
  await expect(assistente).toContainText('enviado para Maria Souza no WhatsApp');
  await page.getByRole('button', { name: 'Fechar' }).click();

  // O painel abre a conversa da Maria com o orçamento, e a OS muda de status
  await expect(page.getByTestId('mensagens-painel')).toContainText('Segue o orçamento da OS #1043');
  await expect(page.getByText('Aguardando aprovação').first()).toBeVisible();
});
