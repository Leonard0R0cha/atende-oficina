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
