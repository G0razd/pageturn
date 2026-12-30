const BLOB_ADDRESS = /blob:[\w:/.-]+/g;

export async function inlineBlobs(html: string, read: (address: string) => Promise<string>) {
  const addresses = new Set(html.match(BLOB_ADDRESS));
  const inlined = new Map<string, string>();
  for (const address of addresses) inlined.set(address, await read(address).catch(() => address));
  return html.replace(BLOB_ADDRESS, (address) => inlined.get(address)!);
}
