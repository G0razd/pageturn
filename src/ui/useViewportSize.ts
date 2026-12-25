import { useEffect, useState } from "react";

const read = () => ({ width: window.innerWidth, height: window.innerHeight });

export function useViewportSize(): { width: number; height: number } {
  const [size, setSize] = useState(read);
  useEffect(() => {
    const update = () =>
      setSize((previous) => {
        const next = read();
        return next.width === previous.width && next.height === previous.height ? previous : next;
      });
    window.addEventListener("resize", update);
    return () => window.removeEventListener("resize", update);
  }, []);
  return size;
}
