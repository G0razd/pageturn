import type { ReaderPlugin } from "../plugins/types.ts";
import { TextFixNotice } from "./TextFixNotice.tsx";

export const textFixPlugin: ReaderPlugin = {
  id: "text-fix",
  setup(reader) {
    const { book } = reader;
    const isArriving = book.kind === "paged" && book.complete !== undefined;
    if (!book.textFix && !isArriving) return {};
    return {
      Notice: () => {
        const { textFix } = book;
        return textFix ? (
          <TextFixNotice
            paged={book.kind === "paged"}
            enabled={textFix.isEnabled()}
            onChange={(enabled) => {
              reader.changeText(() => textFix.setEnabled(enabled));
            }}
          />
        ) : null;
      },
    };
  },
};
