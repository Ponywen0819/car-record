import wasmUrl from 'zxing-wasm/reader/zxing_reader.wasm?url';

export interface QrReaderOverrides {
  wasmBinary?: ArrayBuffer;
}

export type QrImageSource = Blob | { data: Uint8ClampedArray; width: number; height: number };

const locateSelfHostedWasm = (path: string, prefix: string): string =>
  path.endsWith('.wasm') ? wasmUrl : prefix + path;

let currentOverrides: { locateFile: typeof locateSelfHostedWasm; wasmBinary?: ArrayBuffer } = {
  locateFile: locateSelfHostedWasm,
};
let needsPrepare = true;

export function prepareQrReader(overrides?: QrReaderOverrides): void {
  currentOverrides = overrides?.wasmBinary
    ? { locateFile: locateSelfHostedWasm, wasmBinary: overrides.wasmBinary }
    : { locateFile: locateSelfHostedWasm };
  needsPrepare = true;
}

export async function decodeQrCodes(image: QrImageSource): Promise<Uint8Array[]> {
  const { prepareZXingModule, purgeZXingModule, readBarcodes } = await import('zxing-wasm/reader');
  if (needsPrepare) {
    try {
      await prepareZXingModule({ overrides: currentOverrides, fireImmediately: true });
      needsPrepare = false;
    } catch (err) {
      purgeZXingModule();
      needsPrepare = true;
      throw err;
    }
  }
  const results = await readBarcodes(image as Blob | ImageData, {
    formats: ['QRCode'],
    tryHarder: true,
    maxNumberOfSymbols: 4,
  });
  return results.filter((r) => r.isValid).map((r) => new Uint8Array(r.bytes));
}
