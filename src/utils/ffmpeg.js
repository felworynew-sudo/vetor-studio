// FFmpeg.wasm 0.12.10 single-thread core. Loaded on demand, never sends media.
const CDNS = ['https://cdn.jsdelivr.net/npm/', 'https://unpkg.com/'];
const CORE = '@ffmpeg/core@0.12.10/dist/esm/';
let ffPromise = null;
let jobs = 0;
async function asset(url, type) {
  const r = await fetch(url, { signal: AbortSignal.timeout(90000) });
  if (!r.ok) throw new Error('FFmpeg HTTP ' + r.status);
  const bytes = await r.arrayBuffer();
  if (type === 'application/wasm' && new DataView(bytes).getUint32(0) !== 0x0061736d) throw new Error('Expected WASM');
  return URL.createObjectURL(new Blob([bytes], { type }));
}
export function loadFFmpeg(onLog) {
  if (ffPromise) return ffPromise;
  ffPromise = (async () => {
    const { FFmpeg } = await import('@ffmpeg/ffmpeg');
    for (const cdn of CDNS) {
      const ff = new FFmpeg();
      let coreURL, wasmURL;
      try {
        coreURL = await asset(cdn + CORE + 'ffmpeg-core.js', 'text/javascript');
        wasmURL = await asset(cdn + CORE + 'ffmpeg-core.wasm', 'application/wasm');
        if (onLog) ff.on('log', ({ message }) => onLog(message));
        await ff.load({ coreURL, wasmURL });
        jobs = 0;
        return ff;
      } catch (error) {
        ff.terminate();
        if (cdn === CDNS.at(-1)) throw error;
      } finally {
        if (coreURL) URL.revokeObjectURL(coreURL);
        if (wasmURL) URL.revokeObjectURL(wasmURL);
      }
    }
  })().catch((e) => { ffPromise = null; throw e; });
  return ffPromise;
}

let jobChain = Promise.resolve();
async function transcode(file, args, outName, onProgress, retry = true) {
  const ff = await loadFFmpeg();
  const inName = 'input_' + (file.name || 'media').replace(/[^\w.]+/g, '_').slice(-80);
  const prog = ({ progress }) => { if (Number.isFinite(progress)) onProgress?.(Math.max(0, Math.min(1, progress))); };
  ff.on('progress', prog);
  let failed = false;
  try {
    await ff.writeFile(inName, new Uint8Array(await file.arrayBuffer()));
    const code = await ff.exec(['-hide_banner', '-y', '-protocol_whitelist', 'file,pipe', '-i', inName, ...args, outName]);
    if (code !== 0) throw new Error('FFmpeg exit ' + code);
    const bytes = await ff.readFile(outName);
    if (!bytes?.length) throw new Error('Empty output');
    return bytes;
  } catch (e) {
    failed = true;
    if (!retry || !/memory access|bounds|abort|unreachable/i.test(String(e))) throw e;
  } finally {
    ff.off('progress', prog);
    try { await ff.deleteFile(inName); } catch { /* empty */ }
    try { await ff.deleteFile(outName); } catch { /* empty */ }
    // A long batch or a failed decoder can leave the WASM heap unusable.
    if (failed || ++jobs >= 8 || file.size > 64 * 1024 * 1024) { ff.terminate(); ffPromise = null; }
  }
  return transcode(file, args, outName, onProgress, false);
}
export function ffmpegRun(file, args, outName, { onProgress } = {}) {
  const job = jobChain.then(() => transcode(file, args, outName, onProgress));
  jobChain = job.catch(() => {});
  return job;
}

export const MEDIA_ACCEPT = 'audio/*,video/*,.wav,.wave,.mp2,.mp3,.ogg,.oga,.flac,.m4a,.m4b,.mka,.mkv,.aac,.adts,.opus,.aif,.aiff,.aifc,.wma,.amr,.ac3,.eac3,.dts,.ape,.au,.caf,.wv,.tta,.w64,.weba,.webm,.3gp,.avi,.mp4,.mov,.flv,.ogm,.spx,.sbc,.voc,.ircam,.mpc,.m4v,.m2ts,.ts,.vob,.asf,.wmv,.dsf,.dff,.alac,.mpg,.mpeg,.ra,.rm,.tak,.ofr,.shn,.mxf,.m4r,.divx,.nut,.gsm,.dtsma';
export async function decodeMedia(file, context) {
  try {
    const original = await context.decodeAudioData(await file.arrayBuffer());
    if (original.numberOfChannels <= 2) return original;
  } catch { /* Use FFmpeg for codecs unavailable in the browser. */ }
  const wav = await ffmpegRun(file, ['-map', '0:a:0', '-vn', '-ac', '2', '-ar', String(context.sampleRate), '-c:a', 'pcm_f32le'], 'decoded.wav');
  return context.decodeAudioData(wav.buffer.slice(wav.byteOffset, wav.byteOffset + wav.byteLength));
}

// Round-trip checked with @ffmpeg/core. A preset includes the codec, sample depth and container.
const formats = [
  {"id":"mp3","ext":"mp3","codec":"libmp3lame","mime":"audio/mpeg","bitrates":[128,192,256,320],"label":"MP3","fixed":0,"mono":false},
  {"id":"aac","ext":"m4a","codec":"aac","mime":"audio/mp4","bitrates":[96,128,192,256],"label":"AAC (M4A)","fixed":0,"mono":false},
  {"id":"opus","ext":"opus","codec":"libopus","mime":"audio/ogg","bitrates":[48,64,96,128,192],"label":"Opus","fixed":48000,"mono":false},
  {"id":"ogg","ext":"ogg","codec":"libvorbis","mime":"audio/ogg","bitrates":[96,128,192,256],"label":"OGG Vorbis","fixed":0,"mono":false},
  {"id":"flac","ext":"flac","codec":"flac","mime":"audio/flac","bitrates":[],"label":"FLAC","fixed":0,"mono":false},
  {"id":"wav","ext":"wav","codec":"pcm_s16le","mime":"audio/wav","bitrates":[],"label":"WAV 16 bit","fixed":0,"mono":false},
  {"id":"wav24","ext":"wav","codec":"pcm_s24le","mime":"audio/wav","bitrates":[],"label":"WAV 24 bit","fixed":0,"mono":false},
  {"id":"wav32","ext":"wav","codec":"pcm_f32le","mime":"audio/wav","bitrates":[],"label":"WAV Float 32","fixed":0,"mono":false},
  {"id":"alac","ext":"m4a","codec":"alac","mime":"audio/mp4","bitrates":[],"label":"ALAC (M4A)","fixed":0,"mono":false},
  {"id":"aiff","ext":"aiff","codec":"pcm_s16be","mime":"audio/aiff","bitrates":[],"label":"AIFF","fixed":0,"mono":false},
  {"id":"aiff24","ext":"aiff","codec":"pcm_s24be","mime":"audio/aiff","bitrates":[],"label":"AIFF 24 bit","fixed":0,"mono":false},
  {"id":"wavpack","ext":"wv","codec":"wavpack","mime":"audio/x-wavpack","bitrates":[],"label":"WavPack","fixed":0,"mono":false},
  {"id":"tta","ext":"tta","codec":"tta","mime":"audio/x-tta","bitrates":[],"label":"TTA","fixed":0,"mono":false},
  {"id":"caf","ext":"caf","codec":"pcm_s16le","mime":"audio/x-caf","bitrates":[],"label":"CAF","fixed":0,"mono":false},
  {"id":"au","ext":"au","codec":"pcm_s16be","mime":"audio/basic","bitrates":[],"label":"AU","fixed":0,"mono":false},
  {"id":"mka","ext":"mka","codec":"flac","mime":"audio/x-matroska","bitrates":[],"label":"MKA (FLAC)","fixed":0,"mono":false},
  {"id":"webm","ext":"webm","codec":"libopus","mime":"audio/webm","bitrates":[64,96,128,192],"label":"WebM (Opus)","fixed":48000,"mono":false},
  {"id":"adts","ext":"aac","codec":"aac","mime":"audio/aac","bitrates":[96,128,192,256],"label":"AAC (ADTS)","fixed":0,"mono":false},
  {"id":"ac3","ext":"ac3","codec":"ac3","mime":"audio/ac3","bitrates":[128,192,256,384],"label":"AC-3","fixed":0,"mono":false},
  {"id":"eac3","ext":"eac3","codec":"eac3","mime":"audio/eac3","bitrates":[128,192,256,384],"label":"E-AC-3","fixed":0,"mono":false},
  {"id":"wma","ext":"wma","codec":"wmav2","mime":"audio/x-ms-wma","bitrates":[96,128,160,192],"label":"WMA 2","fixed":0,"mono":false},
  {"id":"mp2","ext":"mp2","codec":"mp2","mime":"audio/mpeg","bitrates":[128,192,256,320],"label":"MP2","fixed":0,"mono":false},
  {"id":"ima","ext":"wav","codec":"adpcm_ima_wav","mime":"audio/wav","bitrates":[],"label":"IMA ADPCM","fixed":0,"mono":false},
  {"id":"alaw","ext":"wav","codec":"pcm_alaw","mime":"audio/wav","bitrates":[],"label":"G.711 A-law WAV","fixed":8000,"mono":true},
  {"id":"ulaw","ext":"wav","codec":"pcm_mulaw","mime":"audio/wav","bitrates":[],"label":"G.711 μ-law WAV","fixed":8000,"mono":true},
  {"id":"sbc","ext":"sbc","codec":"sbc","mime":"audio/x-sbc","bitrates":[],"label":"SBC","fixed":0,"mono":false},
  {"id":"w64","ext":"w64","codec":"pcm_s24le","mime":"audio/x-w64","bitrates":[],"label":"Wave64 24 bit","fixed":0,"mono":false},
  {"id":"voc","ext":"voc","codec":"pcm_s16le","mime":"audio/x-voc","bitrates":[],"label":"VOC","fixed":0,"mono":false},
  {"id":"ircam","ext":"ircam","codec":"pcm_s16le","mime":"audio/x-ircam","bitrates":[],"label":"IRCAM","fixed":0,"mono":false},
  {"id":"matroska","ext":"mka","codec":"libopus","mime":"audio/x-matroska","bitrates":[96,128,192,256],"label":"MKA (Opus)","fixed":48000,"mono":false},
  {"id":"mp4","ext":"mp4","codec":"aac","mime":"audio/mp4","bitrates":[96,128,192,256],"label":"MP4 (AAC)","fixed":0,"mono":false},
];
export const AUDIO_FORMATS = Object.fromEntries(formats.map(f => [f.id, {
  ...f,
  args: q => ['-map', '0:a:0', '-vn', '-c:a', f.codec, ...(f.bitrates.length ? ['-b:a', q + 'k'] : [])],
}]));
export function conversionArgs(f, bitrate, rate, channels, normalize) {
  const args = f.args(f.bitrates.includes(bitrate) ? bitrate : f.bitrates[Math.floor(f.bitrates.length / 2)]);
  const hz = f.fixed || rate || (normalize ? 48000 : 0);
  if (hz) args.push('-ar', String(hz));
  if (channels || f.mono) args.push('-ac', f.mono ? '1' : String(channels));
  if (normalize) args.push('-af', 'loudnorm=I=-16:TP=-1.5:LRA=11');
  return args;
}
