import { useState } from "react";
import type { Location } from "../book/types.ts";
import { useT } from "../i18n/I18nProvider.tsx";
import type { ReaderPlugin } from "../plugins/types.ts";
import { ReaderNotice } from "./ReaderNotice.tsx";
import "./placeOffer.css";

export interface OfferedPlace {
  saved: Location;
  other: Location;
  from: "link" | "preview";
}

function PlaceOffer({ saved, other, from, onGo }: OfferedPlace & { onGo(location: Location): void }) {
  const t = useT();
  const [away, setAway] = useState(false);
  const goLabel = from === "link" ? "place.goToLink" : "place.goToPreview";
  return (
    <div className="pt-place-offer">
      <ReaderNotice>
        {!away && <span>{t("place.kept")}</span>}
        <button
          className="pt-button secondary"
          onClick={() => {
            onGo(away ? saved : other);
            setAway(!away);
          }}
        >
          {t(away ? "place.goBack" : goLabel)}
        </button>
      </ReaderNotice>
    </div>
  );
}

export const placeOfferPlugin = (offer: OfferedPlace): ReaderPlugin => ({
  id: "place-offer",
  setup: (reader) => ({
    Notice: () => (
      <PlaceOffer {...offer} onGo={(location) => reader.navigate({ kind: "location", location })} />
    ),
  }),
});
