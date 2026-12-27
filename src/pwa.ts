import { parseLaunchTarget, type LaunchParams } from "./share/links.ts";

interface Launch {
  files?: readonly FileSystemFileHandle[];
  targetURL?: string | null;
}

interface LaunchQueue {
  setConsumer(consumer: (launch: Launch) => void): void;
}

let delivered = false;

export function onLaunch(
  openFile: (file: File) => void,
  openLink: (link: LaunchParams, first: boolean) => void,
): void {
  const queue = (window as unknown as { launchQueue?: LaunchQueue }).launchQueue;
  queue?.setConsumer(({ files, targetURL }) => {
    const first = !delivered;
    delivered = true;
    const handle = files?.[0];
    if (handle) {
      void handle.getFile().then(openFile);
      return;
    }
    const link = parseLaunchTarget(targetURL, window.location.origin);
    if (link) openLink(link, first);
  });
}

export function startedByNavigation() {
  const [navigation] = performance.getEntriesByType("navigation") as PerformanceNavigationTiming[];
  return navigation?.type === "navigate";
}
