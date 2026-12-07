import { useEffect, useState, useSyncExternalStore } from "react";
import { createExportController } from "./exportController.ts";

export function useExport() {
  const [controller] = useState(createExportController);
  const state = useSyncExternalStore(controller.subscribe, controller.getState);
  useEffect(() => controller.cancel, [controller]);
  return { state, start: controller.start, cancel: controller.cancel, reset: controller.reset };
}
