import { WASI, OpenFile, File, PreopenDirectory, ConsoleStdout } from './wasi.js';

self.onmessage = async ({ data }) => {
  try {
    let length = 0;
    const chunks = [];
    const output = new ConsoleStdout(bytes => {
      length += bytes.length;
      if (length > 32 * 1024 * 1024) throw Error('size');
      chunks.push(bytes.slice());
    });
    const wasi = new WASI(['cdr2svg','/input.cdr'], [], [
      new OpenFile(new File(new Uint8Array())), output, new ConsoleStdout(() => {}),
      new PreopenDirectory('/', [['input.cdr', new File(new Uint8Array(data))]]),
    ]);
    const binary = await (await fetch(new URL('./cdr2svg.wasm', import.meta.url))).arrayBuffer();
    const { instance } = await WebAssembly.instantiate(binary, { wasi_snapshot_preview1: wasi.wasiImport });
    const code = wasi.start(instance);
    if (code !== 0 || !length) throw Error('document');
    const blob = new Blob(chunks, { type: 'image/svg+xml' });
    self.postMessage({ xml: await blob.text() });
  } catch (e) {
    self.postMessage({ error: e.message === 'size' ? 'large' : 'unsupported' });
  }
};
