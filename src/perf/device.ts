import { classifyDevice, classifyFrames, type DeviceClass } from "./policy.ts";

interface NavigatorHints {
  deviceMemory?: number;
  connection?: { saveData?: boolean };
}

const PROBE_MS = 500;

function prefersReducedMotion(): boolean {
  try {
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  } catch {
    return false;
  }
}

export function detectDeviceClass(): DeviceClass {
  const hints = navigator as Navigator & NavigatorHints;
  const reducedMotion = prefersReducedMotion();
  return classifyDevice({
    cores: navigator.hardwareConcurrency || undefined,
    memoryGb: hints.deviceMemory,
    saveData: hints.connection?.saveData,
    reducedMotion,
  });
}

export function probeFrameClass(durationMs = PROBE_MS): Promise<DeviceClass> {
  return new Promise((resolve) => {
    const frameTimes: number[] = [];
    let last = 0;
    let start = 0;
    const tick = (now: number) => {
      if (!start) start = now;
      if (last) frameTimes.push(now - last);
      last = now;
      if (now - start < durationMs) requestAnimationFrame(tick);
      else resolve(classifyFrames(frameTimes.slice(1)));
    };
    requestAnimationFrame(tick);
  });
}
