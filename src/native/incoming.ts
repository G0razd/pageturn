import { isPack } from "../handover/pack.ts";
import { BRING_HASH } from "../shell.ts";
import { onNative, readIncoming, takeIncoming } from "./bridge.ts";

function mailbox<Item>() {
  const waiting: Item[] = [];
  let taker: ((item: Item) => void) | null = null;
  return {
    put(item: Item) {
      if (taker) taker(item);
      else waiting.push(item);
    },
    take(next: (item: Item) => void) {
      taker = next;
      waiting.splice(0).forEach((item) => next(item));
      return () => {
        if (taker === next) taker = null;
      };
    },
    isFull: () => waiting.length > 0,
  };
}

const packs = mailbox<File>();
const books = mailbox<File | null>();

export const onPack = packs.take;
export const onBook = books.take;
export const isPackWaiting = packs.isFull;

async function sort(file: File) {
  if (!(await isPack(file))) return books.put(file);
  packs.put(file);
  window.location.hash = BRING_HASH;
}

export function openPickedBook(file: File) {
  void sort(file);
}

export function watchIncoming() {
  const refuse = () => books.put(null);
  const collect = async () => {
    for (const incoming of await takeIncoming())
      await readIncoming(incoming).then((file) => sort(file), refuse);
  };
  const look = () => void collect().catch(refuse);
  onNative("incoming", look);
  look();
}
