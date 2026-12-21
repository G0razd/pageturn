const MAX_EMAIL_LENGTH = 254;
const EMAIL_SHAPE = /^[^\s@]+@[^\s@.]+(?:\.[^\s@.]+)+$/;

export type SignupError = "email" | "consent";

export function signupError(input: { email: unknown; consent: unknown }): SignupError | null {
  if (typeof input.email !== "string") return "email";
  const email = input.email.trim();
  if (email.length > MAX_EMAIL_LENGTH || !EMAIL_SHAPE.test(email)) return "email";
  return input.consent === true ? null : "consent";
}
