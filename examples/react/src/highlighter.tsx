import { useState } from "react";
import type { ReaderPlugin, TextSpan } from "pageturn-reader";

export const highlighterPlugin: ReaderPlugin = {
  id: "highlighter",
  messages: {
    en: { mark: "Highlight", list: "Highlights", count: { one: "{count} mark", other: "{count} marks" } },
    de: {
      mark: "Markieren",
      list: "Markierungen",
      count: { one: "{count} Stelle", other: "{count} Stellen" },
    },
  },
  setup(reader) {
    let marks: TextSpan[] = [];

    function List() {
      const [shown, setShown] = useState(marks);
      const clear = () => {
        marks = [];
        reader.decorate("mark", marks);
        setShown(marks);
      };
      return (
        <div>
          <p>{reader.t("count", { count: shown.length })}</p>
          <button onClick={clear}>×</button>
        </div>
      );
    }

    return {
      decorations: { mark: "background-color: gold; color: black;" },
      selectionActions: [
        {
          id: "mark",
          label: "mark",
          shortcut: "h",
          isAvailable: ({ span }) => span !== undefined,
          run: ({ span }) => {
            if (span) marks = [...marks, span];
            reader.decorate("mark", marks);
          },
        },
      ],
      toolbar: [{ id: "list", label: "list", icon: "★", panel: "list" }],
      panels: [{ id: "list", title: "list", Content: List }],
    };
  },
};
