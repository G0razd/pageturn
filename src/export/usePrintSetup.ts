import { useEffect, useMemo, useState } from "react";
import { useSettings } from "../reader/settings.ts";
import {
  loadPrintOptions,
  printTypography,
  savePrintSetup,
  type PrintOptions,
  type PrintSetup,
} from "./printOptions.ts";

export function usePrintSetup() {
  const [settings] = useSettings();
  const [options, setOptions] = useState(loadPrintOptions);
  const setup = useMemo<PrintSetup>(
    () => ({ options, typography: printTypography(settings) }),
    [options, settings],
  );
  useEffect(() => savePrintSetup(setup), [setup]);
  const update = (patch: Partial<PrintOptions>) => setOptions((current) => ({ ...current, ...patch }));
  return { setup, update };
}
