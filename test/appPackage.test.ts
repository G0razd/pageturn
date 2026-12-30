import { expect, it } from "vitest";
import publisher from "../publisher.json";
import gradle from "../src-tauri/gen/android/app/build.gradle.kts?raw";
import manifest from "../src-tauri/gen/android/app/src/main/AndroidManifest.xml?raw";
import app from "../src-tauri/tauri.conf.json";
import openWith from "../src-tauri/windows/open-with.nsh?raw";
import { extensionsOf, FILE_TYPES } from "../src/fileTypes.ts";

const between = (text: string, start: string, end: string) => {
  const from = text.indexOf(start);
  return text.slice(from, text.indexOf(end, from));
};

it("offers the app on Android for every book type, by opening and by sharing", () => {
  const opened = between(manifest, "android.intent.action.VIEW", "</intent-filter>");
  const shared = between(manifest, "android.intent.action.SEND", "</intent-filter>");
  const types = FILE_TYPES.flatMap(({ accept }) => Object.keys(accept));
  expect(types).toContain("application/epub+zip");
  expect(types.filter((type) => !opened.includes(`"${type}"`))).toEqual([]);
  expect(types.filter((type) => !shared.includes(`"${type}"`))).toEqual([]);
});

it("offers the app on Windows for every book extension", () => {
  const listed = between(openWith, "!macro EachBookType", "!macroend");
  const extensions = FILE_TYPES.flatMap(extensionsOf).map((extension) => extension.slice(1));
  expect(extensions).toContain("azw3");
  expect(extensions.filter((extension) => !listed.includes(`"${extension}"`))).toEqual([]);
});

it("has one package name and one publisher in every place that states them", () => {
  expect(app.identifier).toBe(publisher.packageName);
  expect(app.bundle.publisher).toBe(publisher.publisher);
  expect(gradle).toContain(`applicationId = "${publisher.packageName}"`);
});
