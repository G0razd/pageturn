interface DjVuTask<T> {
  run(): Promise<T>;
}

interface DjVuBookmark {
  description: string;
  url: string;
  children?: DjVuBookmark[];
}

interface DjVuPageTask {
  getImageData(): DjVuTask<ImageData>;
  getText(): DjVuTask<string>;
  getWidth(): DjVuTask<number>;
  getHeight(): DjVuTask<number>;
  getRotation(): DjVuTask<number>;
}

interface DjVuWorkerInstance {
  doc: {
    getPagesQuantity(): DjVuTask<number>;
    getContents(): DjVuTask<DjVuBookmark[] | null>;
    getPage(number: number): DjVuPageTask;
  };
  run<T extends unknown[]>(...tasks: { [K in keyof T]: DjVuTask<T[K]> }): Promise<T>;
  createDocument(buffer: ArrayBuffer): Promise<void>;
  terminate(): void;
}

declare const DjVu: {
  Worker: new () => DjVuWorkerInstance;
};
