# Plugins

A `ReaderPlugin` adds buttons, panels, selection actions, text marks, shortcuts and a settings tab to the reader.
Search, Define/Explain and the text fix notice are plugins themselves (`src/plugins/builtIn.ts`), so everything here
is used by the app every day.

```tsx
import { useState } from "react";
import type { TextSpan } from "../book/types.ts";
import type { ReaderPlugin } from "../plugins/types.ts";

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
```

To add a plugin to the app, append it to `BUILT_IN_PLUGINS`. `Reader` takes the list as its `plugins` prop.

## Lifecycle

`setup(reader)` runs once per open book and returns the plugin's parts. State kept in the closure of `setup` belongs to
that book and is gone when it closes. `onOpen` runs after the reader is on screen; the function it returns runs when the
book closes. Plugins are set up again when the book or the list of plugin ids changes, not when the reader gets a new
array with the same ids. `setup` must not call `reader.decorate`; call it from `onOpen` or from an event.

An id (of a plugin or a decoration) is lowercase letters, digits and dashes and starts with a letter. A wrong or repeated
plugin id throws when the book opens.

## What a plugin returns (`PluginParts`)

| Part               | What it adds                                                                                                                                                                                               |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `toolbar`          | Top bar buttons. `panel` opens one of the plugin's panels, `onClick` runs code. `placement: "start"` puts it beside Contents. On a narrow bar it moves to the More menu unless it is `pinned`.             |
| `panels`           | Drawers (`side`, right by default) with a title and `Content`. One panel is open at a time.                                                                                                                |
| `selectionActions` | Buttons on the bar over selected text. `run` does something at once, `Card` shows a component by the selection. `shortcut` is one key that works while the bar shows and then wins over the reader's keys. |
| `decorations`      | Names and their CSS. Only the properties the `::highlight()` selector allows work: colours, `text-decoration`, `text-shadow`.                                                                              |
| `shortcuts`        | Keys that work anywhere in the reader except text fields. They win over the reader's own keys.                                                                                                             |
| `settingsTab`      | A tab in the reading settings.                                                                                                                                                                             |
| `Notice`           | A component shown over the page, such as the text fix message.                                                                                                                                             |
| `onOpen`           | See Lifecycle.                                                                                                                                                                                             |

## What a plugin gets (`PluginReader`)

- `book`, `bookId`: the open book, and its library id (none in an embed, the `bookId` prop in the
  [React package](package.md), which exports these types and the built-in plugins).
- `t(key, params)`: the plugin's own message in the reader's language, then its English one, then the reader's message
  with that key, then the key itself. `label` and `title` fields go through it too, so plain text also works there.
- `position()`, `navigate(request)`, `unitLabel(unit)`: where the reader is, jump somewhere, the name of a chapter or
  page.
- `textOf(unit)`: the plain text of a chapter or page. A `TextSpan` (`{ unit, start, end }`) holds offsets into it.
- `decorate(name, spans)`: replaces all marks of that decoration; `[]` removes them.
- `openPanel(id)`: opens one of the plugin's panels, `null` closes the open one.
- `changeText(change)`: runs `change`, which may edit the book's text, and draws the book again. `change` sees the text
  without the reader's own Fix text rules; they are applied again after it.

## How it works

- `registry.ts` is pure: it validates and activates plugins, collects their parts, resolves messages and shortcuts and
  names decorations. `usePlugins.ts` is the React side. There is no global plugin list; two readers on one page keep
  their marks apart through a prefix per reader (`pt-1_search_hit`).
- Marks are drawn by `reader/decorations.ts` with the CSS Custom Highlight API, so they never change the book's DOM.
  Book view shows clones of the chapter, and each page is painted when it is filled. Browsers without the API show no
  marks and everything else works.
- The selection bar (`SelectionBar.tsx`) always ends with Copy.

**Open:** marks and `TextSelection.span` work in reflowed books only. The PDF text layer splits text differently from
`textOf`, so its offsets do not match yet.

Tests: `test/{pluginRegistry,decorations,textRange,topbar,settingsTabs}.test.ts`, `test/{usePlugins,selectionBar,useTextRules}.test.tsx`.
