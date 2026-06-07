/**
 * Validações Zod-like para os fluxos de credenciais.
 *
 * Usamos funções validadoras puras (sem dependência em `zod`) para manter
 * o bundle pequeno. As regras:
 *
 *   - email   : RFC-style (string + '@' + '.' no domínio)
 *   - name    : 1..80 chars, trim, sem caracteres de controle
 *   - password: 12..128 chars, sem regras de composição (NIST 800-63B)
 *               — apenas comprimento.
 *
 * O medidor de força (`passwordStrengthScore`) é puramente sugestivo
 * (visual). NUNCA bloqueia o submit.
 */

export type FieldError = string | null;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function validateEmail(value: string): FieldError {
  const v = value.trim();
  if (!v) return "Informe seu e-mail.";
  if (v.length > 254) return "E-mail muito longo.";
  if (!EMAIL_RE.test(v)) return "E-mail inválido.";
  return null;
}

export function validateName(value: string): FieldError {
  const v = value.trim();
  if (!v) return "Informe seu nome.";
  if (v.length < 1) return "Nome muito curto.";
  if (v.length > 80) return "Nome muito longo.";
  if (/[\u0000-\u001f\u007f]/.test(v)) return "Nome contém caracteres inválidos.";
  return null;
}

export function validatePassword(value: string): FieldError {
  if (!value) return "Informe uma senha.";
  if (value.length < 12) return "A senha deve ter no mínimo 12 caracteres.";
  if (value.length > 128) return "A senha deve ter no máximo 128 caracteres.";
  return null;
}

/**
 * Score 0..4 (fraco → forte). Apenas sugestivo.
 * Critérios:
 *   +1 se length >= 12
 *   +1 se length >= 16
 *   +1 se contém pelo menos uma classe (lower/upper/digit/symbol)
 *   +1 se contém pelo menos 3 classes
 */
export function passwordStrengthScore(value: string): 0 | 1 | 2 | 3 | 4 {
  if (!value) return 0;
  let score = 0;
  if (value.length >= 12) score++;
  if (value.length >= 16) score++;
  const classes = [
    /[a-z]/.test(value),
    /[A-Z]/.test(value),
    /\d/.test(value),
    /[^A-Za-z0-9]/.test(value),
  ].filter(Boolean).length;
  if (classes >= 1) score++;
  if (classes >= 3) score++;
  return Math.min(4, score) as 0 | 1 | 2 | 3 | 4;
}

export const STRENGTH_LABELS = ["Muito fraca", "Fraca", "Razoável", "Boa", "Forte"] as const;
