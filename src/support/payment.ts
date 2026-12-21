export const PRESET_AMOUNTS = [50, 100, 250, 500];
export const MIN_AMOUNT = 20;
export const MAX_AMOUNT = 10000;

const PLACEHOLDER_IBAN = "CZ0000000000000000000000";
const PLACEHOLDER_HOLDER = "Pageturn (placeholder)";
const PAYMENT_MESSAGE = "PAGETURN SUPPORT";

export type PaymentDetails = {
  iban: string;
  holder: string;
  amount: string;
  currency: string;
  message: string;
  variableSymbol: string;
};

export function parseAmount(input: string): number | null {
  const match = /^(\d+)(?:\s*Kč)?$/i.exec(input.trim());
  if (!match) return null;
  const amount = Number(match[1]);
  return amount >= MIN_AMOUNT && amount <= MAX_AMOUNT ? amount : null;
}

export function formatIban(iban: string): string {
  return iban.replace(/(.{4})(?=.)/g, "$1 ");
}

export function supportReference(now: Date): string {
  const part = (value: number) => String(value).padStart(2, "0");
  return (
    part(now.getUTCFullYear() % 100) +
    part(now.getUTCMonth() + 1) +
    part(now.getUTCDate()) +
    part(now.getUTCHours()) +
    part(now.getUTCMinutes())
  );
}

export function paymentDetails(amount: number, reference: string): PaymentDetails {
  return {
    iban: PLACEHOLDER_IBAN,
    holder: PLACEHOLDER_HOLDER,
    amount: amount.toFixed(2),
    currency: "CZK",
    message: PAYMENT_MESSAGE,
    variableSymbol: reference,
  };
}

export function spayd(details: PaymentDetails): string {
  const message = details.message.replaceAll("*", "");
  return `SPD*1.0*ACC:${details.iban}*AM:${details.amount}*CC:${details.currency}*MSG:${message}*X-VS:${details.variableSymbol}`;
}
