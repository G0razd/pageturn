import { lookupPlugin } from "../lookup/plugin.tsx";
import { textFixPlugin } from "../reader/textFixPlugin.tsx";
import { searchPlugin } from "../search/plugin.tsx";
import type { ReaderPlugin } from "./types.ts";

export const BUILT_IN_PLUGINS: readonly ReaderPlugin[] = [searchPlugin, lookupPlugin, textFixPlugin];
