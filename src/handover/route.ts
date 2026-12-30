export interface SendRoute {
  port: number;
  key: string;
}

const SEND_HASH = "#/send";

export const sendAddress = (webApp: string, target?: SendRoute) =>
  `${webApp}/${SEND_HASH}${target ? `?port=${target.port}&key=${target.key}` : ""}`;

export function parseSendRoute(hash: string): { target: SendRoute | null } | null {
  const [path, query = ""] = hash.split("?", 2);
  if (path !== SEND_HASH) return null;
  const params = new URLSearchParams(query);
  const port = Number(params.get("port"));
  const key = params.get("key") ?? "";
  const valid = Number.isInteger(port) && port > 1023 && port < 65536 && /^[0-9a-f]{32}$/.test(key);
  return { target: valid ? { port, key } : null };
}
