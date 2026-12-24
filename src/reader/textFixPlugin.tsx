import type { ReaderPlugin } from "../plugins/types.ts";
import { TextFixNotice } from "./TextFixNotice.tsx";

export const textFixPlugin: ReaderPlugin = {
  id: "text-fix",
  setup(reader) {
    const { book } = reader;
    const { textFix } = book;
    if (!textFix) return {};
    return {
      Notice: () => (
        <TextFixNotice
          paged={book.kind === "paged"}
          enabled={textFix.isEnabled()}
          onChange={(enabled) => {
            textFix.setEnabled(enabled);
            reader.refreshText();
          }}
        />
      ),
    };
  },
};
