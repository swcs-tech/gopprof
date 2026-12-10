/// <reference lib="webworker" />
declare const Go: new () => {
  importObject: WebAssembly.Imports;
  run(instance: WebAssembly.Instance): Promise<void>;
};
declare const gofuncParse: (kind: string, data: Uint8Array) => string;

self.onmessage = async (event: MessageEvent<{ kind: string; data: ArrayBuffer }>) => {
  try {
    const runtimePath = '/wasm_exec.js';
    await import(/* @vite-ignore */ runtimePath);
    const go = new Go();
    const response = await fetch('/trace.wasm');
    if (!response.ok)
      throw new Error('Browser parser is missing. Run make wasm before building the website.');
    const { instance } = await WebAssembly.instantiate(
      await response.arrayBuffer(),
      go.importObject,
    );
    void go.run(instance);
    const result = JSON.parse(gofuncParse(event.data.kind, new Uint8Array(event.data.data)));
    if (result.error) throw new Error(result.error);
    self.postMessage({ result });
  } catch (error) {
    self.postMessage({ error: String(error) });
  }
};
