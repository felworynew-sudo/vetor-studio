import { stemWindows, SEGMENT } from '../src/audio-engine/demucs.js';
import assert from 'node:assert/strict';
for (const length of [1, 2000, SEGMENT - 1, SEGMENT, SEGMENT + 1,SEGMENT*7,44100*60*10]) {
  for (const r of [0,0.01,0.5,0.99999]) {
    const windows = stemWindows(length, Math.floor(SEGMENT * .75), 2, () => r);
    let cursor = 0;
    let passes = 0;
    for (const { start,offset,chunkLen } of windows) {
      const trim = offset - start;
      assert(trim >= 0 && trim + chunkLen <= SEGMENT && chunkLen > 0);
      assert(offset <= cursor && offset + chunkLen <= length);
      cursor = offset + chunkLen;
      if (cursor === length) { passes++; cursor = 0; }
    }
    assert.equal(passes,2);
  }
}
console.log('28 shifted window checks passed');
