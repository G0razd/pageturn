// @vitest-environment jsdom
import { act, useEffect, useRef, useState } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { I18nProvider } from "../src/i18n/I18nProvider.tsx";
import { Drawer } from "../src/reader/Drawer.tsx";
import { ActionButton, MoreMenu } from "../src/reader/MoreMenu.tsx";
import { useDrawerFocus } from "../src/reader/useDrawerFocus.ts";

let host: HTMLDivElement;
let root: Root;

function OwnField() {
  const field = useRef<HTMLInputElement>(null);
  useEffect(() => field.current?.focus(), []);
  return <input ref={field} aria-label="Search field" />;
}

function Toolbar() {
  const [panel, setPanel] = useState<string | null>(null);
  useDrawerFocus(panel);
  const close = () => setPanel(null);
  const drawer = { side: "left", hearsKey: () => true, onClose: close } as const;
  return (
    <>
      <button onClick={() => setPanel("toc")}>Contents</button>
      <button onClick={() => setPanel("search")}>Search</button>
      <button onClick={close}>Elsewhere</button>
      <MoreMenu>
        <ActionButton
          labelled
          active={false}
          label="Fix text"
          title="Fix text"
          icon={null}
          onClick={() => setPanel("fixText")}
        />
      </MoreMenu>
      <Drawer {...drawer} open={panel === "toc"} title="Contents of the book" closeLabel="Close contents">
        <button onClick={() => setPanel("search")}>Search instead</button>
      </Drawer>
      <Drawer {...drawer} open={panel === "search"} title="Search the book" closeLabel="Close search">
        <OwnField />
      </Drawer>
      <Drawer {...drawer} open={panel === "fixText"} title="Fix the text" closeLabel="Close fix text">
        <button onClick={() => setPanel("search")}>Search from fix text</button>
      </Drawer>
    </>
  );
}

const control = (name: string) =>
  [...host.querySelectorAll<HTMLElement>("button, input")].find(
    (item) => (item.getAttribute("aria-label") ?? item.textContent) === name,
  )!;

const press = (name: string) =>
  act(() => {
    control(name).focus();
    control(name).click();
  });

const escape = () =>
  act(() =>
    document.activeElement!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
  );

const focused = () => {
  const item = document.activeElement!;
  return item === document.body ? "nothing" : (item.getAttribute("aria-label") ?? item.textContent);
};

const drawerNamed = (title: string) =>
  [...host.querySelectorAll("aside")].find(
    (item) => document.getElementById(item.getAttribute("aria-labelledby")!)?.textContent === title,
  )!;

beforeEach(() => {
  Object.assign(globalThis, { IS_REACT_ACT_ENVIRONMENT: true });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
  act(() =>
    root.render(
      <I18nProvider locale="en">
        <Toolbar />
      </I18nProvider>,
    ),
  );
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
  vi.restoreAllMocks();
});

it("moves the focus to the close button and gives it back on Escape", () => {
  press("Contents");
  expect(focused()).toBe("Close contents");
  escape();
  expect(focused()).toBe("Contents");
});

it("leaves the focus on the field that a panel focuses itself", () => {
  press("Search");
  expect(focused()).toBe("Search field");
  press("Close search");
  expect(focused()).toBe("Search");
});

it("gives the focus back to the More button when the menu item is gone", () => {
  press("More actions");
  press("Fix text");
  expect(focused()).toBe("Close fix text");
  expect(control("Fix text")).toBeUndefined();
  escape();
  expect(focused()).toBe("More actions");
});

it("remembers the first button when one drawer replaces another", () => {
  press("Contents");
  press("Search instead");
  expect(focused()).toBe("Search field");
  escape();
  expect(focused()).toBe("Contents");

  press("More actions");
  press("Fix text");
  press("Search from fix text");
  escape();
  expect(focused()).toBe("More actions");
});

it("does not take the focus from a control outside the drawer", () => {
  press("Contents");
  press("Elsewhere");
  expect(focused()).toBe("Elsewhere");
});

it("does not focus the button again when a mouse opened the drawer, so Space still turns the page", () => {
  const matches = Element.prototype.matches;
  vi.spyOn(Element.prototype, "matches").mockImplementation(function (this: Element, selector: string) {
    return selector !== ":focus-visible" && matches.call(this, selector);
  });
  press("Contents");
  expect(focused()).toBe("Close contents");
  escape();
  expect(focused()).not.toBe("Contents");
});

it("announces an open drawer by its title and keeps the closed ones out of reach", () => {
  press("Contents");
  const open = drawerNamed("Contents of the book");
  expect(open.getAttribute("role")).toBe("dialog");
  expect(open.hasAttribute("inert")).toBe(false);
  expect(drawerNamed("Search the book").hasAttribute("inert")).toBe(true);
  escape();
  expect(open.hasAttribute("inert")).toBe(true);
});
