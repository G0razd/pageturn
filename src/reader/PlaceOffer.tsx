import { useState } from "react";
import type { Location } from "../book/types.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import type { PluginReader, ReaderPlugin } from "../plugins/types.ts";
import { ReaderNotice } from "./ReaderNotice.tsx";
import "./placeOffer.css";

export interface OfferedPlace {
  other: Location;
  from: "link" | "preview";
}

interface OfferState {
  back: Location | null;
  closed: boolean;
}

function PlaceOffer({
  other,
  from,
  reader,
  state,
}: OfferedPlace & { reader: PluginReader; state: OfferState }) {
  const t = useT();
  const [away, setAway] = useState(state.back !== null);
  const goLabel = from === "link" ? "place.goToLink" : "place.goToPreview";
  if (state.closed) return null;

  const go = () => {
    const location = state.back ?? other;
    state.back = state.back ? null : reader.position().location;
    reader.navigate({ kind: "location", location });
    setAway(state.back !== null);
  };

  return (
    <div className="pt-place-offer">
      <ReaderNotice
        stays
        onClose={() => {
          state.closed = true;
        }}
      >
        {!away && <span>{t("place.kept")}</span>}
        <button className="pt-button secondary" onClick={go}>
          {t(away ? "place.goBack" : goLabel)}
        </button>
      </ReaderNotice>
    </div>
  );
}

export const placeOfferPlugin = (offer: OfferedPlace): ReaderPlugin => ({
  id: "place-offer",
  setup(reader) {
    const state: OfferState = { back: null, closed: false };
    return { Notice: () => <PlaceOffer {...offer} reader={reader} state={state} /> };
  },
});
