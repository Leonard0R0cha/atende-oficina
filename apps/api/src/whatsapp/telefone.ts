import { z } from 'zod';

/**
 * Telefone no formato que o WhatsApp usa (E.164 sem o "+"): só dígitos e
 * com DDI. Com "+" o DDI já veio; sem ele, número com DDD + 8 ou 9 dígitos
 * é tratado como brasileiro e ganha o 55.
 */
export const telefoneWhatsapp = z
  .string()
  .transform((t) => {
    const digitos = t.replace(/\D/g, '');
    const semDdi = !t.trim().startsWith('+') && (digitos.length === 10 || digitos.length === 11);
    return semDdi ? `55${digitos}` : digitos;
  })
  .pipe(z.string().min(11, 'telefone inválido').max(15, 'telefone inválido'));
