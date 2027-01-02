import { useEffect, useRef, type RefObject } from "react";
import type { ReflowBook } from "../book/types.ts";
import { setWidePicturesApart } from "./widePictures.ts";

export function useWidePictures(article: RefObject<HTMLElement | null>, book: ReflowBook): () => void {
  const undo = useRef<(() => void)[]>([]);

  const arrange = () => {
    for (const restore of undo.current) restore();
    undo.current = article.current ? setWidePicturesApart(article.current) : [];
  };

  useEffect(() => {
    const element = article.current;
    if (!element) return;
    let frame = 0;
    const onLoad = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(arrange);
    };
    element.addEventListener("load", onLoad, true);
    return () => {
      element.removeEventListener("load", onLoad, true);
      cancelAnimationFrame(frame);
    };
  }, [book]);

  return arrange;
}
