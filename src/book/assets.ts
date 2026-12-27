export interface ReaderAssets {
  pdfWorker?: string;
  pdfCharacterMaps?: string;
  unrarWasm?: string;
  djvuScript?: string;
}

const configured: ReaderAssets = {};

export const configureAssets = (assets: ReaderAssets) => void Object.assign(configured, assets);

export const assetUrl = (name: keyof ReaderAssets) => configured[name];
