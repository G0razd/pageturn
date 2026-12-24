import { useState } from "react";
import { unitCount } from "../book/types.ts";
import type { ReaderPlugin } from "../plugins/types.ts";
import { SearchPanel } from "../reader/SearchPanel.tsx";
import { Icon } from "../ui/Icon.tsx";

const HIT = "hit";

export const searchPlugin: ReaderPlugin = {
  id: "search",
  setup(reader) {
    let lastQuery = "";

    function Content() {
      const [query, setQuery] = useState(lastQuery);
      return (
        <SearchPanel
          count={unitCount(reader.book)}
          textOf={reader.textOf}
          unitLabel={reader.unitLabel}
          query={query}
          onQuery={(value) => {
            lastQuery = value;
            setQuery(value);
            if (!value) reader.decorate(HIT, []);
          }}
          onSelect={({ unit, start, end }) => {
            reader.decorate(HIT, [{ unit, start, end }]);
            reader.navigate({ kind: "text", unit, start, end });
          }}
        />
      );
    }

    return {
      toolbar: [
        {
          id: "open",
          label: "reader.search",
          title: "reader.searchTitle",
          icon: <Icon name="search" />,
          placement: "start",
          pinned: true,
          panel: "find",
        },
      ],
      panels: [{ id: "find", title: "reader.search", closeLabel: "reader.closeSearch", Content }],
      decorations: { [HIT]: "background-color: var(--pt-highlight); color: inherit;" },
      shortcuts: [{ key: "f", ctrl: true, run: () => reader.openPanel("find") }],
    };
  },
};
