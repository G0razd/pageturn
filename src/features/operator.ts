const OPERATOR = ["VITE_OPERATOR_NAME", "VITE_OPERATOR_EMAIL"];

export function missingOperator(env: Record<string, string | undefined>): string[] {
  if (!env.VITE_SYNC_URL && !env.VITE_SIGN_UPS_URL) return [];
  return OPERATOR.filter((name) => !env[name]?.trim());
}
