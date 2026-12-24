import assert from 'node:assert/strict';
import { plan, run } from '../src/audio-engine/pipeline.js';
import { AUDIO_FORMATS, conversionArgs } from '../src/utils/ffmpeg.js';

const sr = 24000;
const probe = { sampleRate: sr, snrDb: 36, noiseFloorDb: -51, clipping: { ratio: 0 }, lufs: -17, truePeakDb: -2, cutoffHz: 11000 };
assert.equal(plan({ ...probe, samplePeakDb: -96 }, 'voice').steps.length, 0);
for (const denoise of ['on', 'off', 'auto']) {
  const count = plan(probe, 'ai', { denoise }).steps.filter(s => s.id === 'spectral-denoise').length;
  assert.equal(count, denoise === 'off' ? 0 : 1);
}
const left = new Float32Array(sr);
for (let i = 700; i < sr; i += 1409) left[i] = 0.3;
const right = left.map(v => v / 2);
const denoise = pair => run(pair, sr, { steps: [{ id: 'denoise', engine: 'spectral', attenLimDb: 10 }] });
const result = await denoise([left, right]);
assert.equal(result.log[0].monoPath, false);
const rms = x => Math.sqrt(x.reduce((s,v) => s + v*v, 0) / x.length);
const balance = 20 * Math.log10(rms(result.chans[0]) / rms(result.chans[1]));
assert.ok(Math.abs(balance - 6.02) < 0.25, String(balance));
assert.equal((await denoise([left, left])).log[0].monoPath, true);
for (const f of Object.values(AUDIO_FORMATS)) {
  const args = conversionArgs(f, 192, 0, 0, true);
  assert(!args.includes('undefinedk'));
  assert(args.includes(String(f.fixed || 48000)));
}
console.log('Stereo delta dB', balance, 'formats', Object.keys(AUDIO_FORMATS).length);
