import { t } from "../i18n/translate.ts";
import { BookError } from "./bookError.ts";

const FIRST_RECORD_OFFSET = 78;
const ENCRYPTION_OFFSET = 12;
const XML_ENCRYPTION = "http://www.w3.org/2001/04/xmlenc#";
const FONT_ALGORITHMS = ["http://www.idpf.org/2008/embedding", "http://ns.adobe.com/pdf/enc#RC"];

export const protectedBook = () => new BookError(t("book.protected"));

export async function isProtectedMobi(file: Blob): Promise<boolean> {
  const offset = await file.slice(FIRST_RECORD_OFFSET, FIRST_RECORD_OFFSET + 4).arrayBuffer();
  if (offset.byteLength < 4) return false;
  const at = new DataView(offset).getUint32(0) + ENCRYPTION_OFFSET;
  const encryption = await file.slice(at, at + 2).arrayBuffer();
  return encryption.byteLength === 2 && new DataView(encryption).getUint16(0) !== 0;
}

export function protectedFiles(encryptionXml: string): string[] {
  const xml = new DOMParser().parseFromString(encryptionXml, "application/xml");
  const attribute = (data: Element, tag: string, name: string) =>
    data.getElementsByTagNameNS(XML_ENCRYPTION, tag)[0]?.getAttribute(name) ?? "";
  return Array.from(xml.getElementsByTagNameNS(XML_ENCRYPTION, "EncryptedData"))
    .filter((data) => !FONT_ALGORITHMS.includes(attribute(data, "EncryptionMethod", "Algorithm")))
    .map((data) => attribute(data, "CipherReference", "URI"));
}
