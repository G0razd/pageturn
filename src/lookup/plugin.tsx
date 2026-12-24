import { useState } from "react";
import type { ReaderPlugin, SelectionAction, SelectionCardProps } from "../plugins/types.ts";
import { LookupCard } from "./LookupCard.tsx";
import { detectLanguage, type LookupLanguage } from "./language.ts";
import type { LookupKind } from "./lookup.ts";
import { lookupAvailability } from "./selection.ts";

function lookupAction(kind: LookupKind, shortcut: string, bookLanguage?: string): SelectionAction {
  function Card({ selection, close }: SelectionCardProps) {
    const [override, setOverride] = useState<LookupLanguage | null>(null);
    return (
      <LookupCard
        kind={kind}
        text={selection.text}
        language={override ?? detectLanguage(selection.text, bookLanguage)}
        onLanguage={setOverride}
        onClose={close}
      />
    );
  }
  return {
    id: kind,
    label: `lookup.${kind}`,
    description: `lookup.${kind}Label`,
    shortcut,
    isAvailable: ({ text }) => lookupAvailability(text)[kind],
    Card,
  };
}

export const lookupPlugin: ReaderPlugin = {
  id: "lookup",
  setup: ({ book }) => ({
    selectionActions: [
      lookupAction("define", "d", book.language),
      lookupAction("explain", "e", book.language),
    ],
  }),
};
