import { useEffect, useState } from "react";
import { detectDeviceClass, probeFrameClass } from "./device.ts";
import { isLight, type DeviceClass, type PerformanceSetting } from "./policy.ts";

let probed: DeviceClass | null = null;

export function usePerformance(setting: PerformanceSetting): boolean {
  const [device, setDevice] = useState<DeviceClass>(() =>
    detectDeviceClass() === "slow" ? "slow" : (probed ?? "fast"),
  );
  useEffect(() => {
    if (probed || device === "slow" || setting !== "auto") return;
    let cancelled = false;
    void probeFrameClass().then((measured) => {
      probed = measured;
      if (!cancelled && measured === "slow") setDevice("slow");
    });
    return () => {
      cancelled = true;
    };
  }, [setting, device]);
  return isLight(setting, device);
}
