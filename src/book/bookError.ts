import { t } from "../i18n/translate.ts";

export class BookError extends Error {
  override name = "BookError";
}

export const lockedArchive = (cause: unknown) => new BookError(t("error.archiveLocked"), { cause });

export const decoderUnavailable = (cause: unknown) => new BookError(t("error.needsConnection"), { cause });

export function openingError(failure: unknown): BookError {
  if (failure instanceof BookError) return failure;
  console.error(failure);
  return new BookError(t("error.damaged"), { cause: failure });
}

export async function loadPart<T>(part: Promise<T>): Promise<T> {
  try {
    return await part;
  } catch (failure) {
    throw new BookError(failure instanceof Error ? failure.message : String(failure), { cause: failure });
  }
}
