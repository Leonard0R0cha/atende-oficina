import { telefoneWhatsapp } from './whatsapp.controller';

describe('telefoneWhatsapp', () => {
  it.each([
    ['(35) 99999-0001', '5535999990001'],
    ['+55 35 99999-0001', '5535999990001'],
    ['3534210000', '553534210000'],
    ['+1 415 555 0100', '14155550100'],
  ])('%s vira %s', (entrada, esperado) => {
    expect(telefoneWhatsapp.parse(entrada)).toBe(esperado);
  });

  it('recusa número curto demais', () => {
    expect(telefoneWhatsapp.safeParse('12345').success).toBe(false);
  });
});
