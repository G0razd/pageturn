export function prepareBlobs() {
  Blob.prototype.arrayBuffer ??= function (this: Blob) {
    return new Promise((resolve) => {
      const source = new FileReader();
      source.onload = () => resolve(source.result as ArrayBuffer);
      source.readAsArrayBuffer(this);
    });
  };
}
