// Windows Cardfile MGC and RRG, text records only. Never activate embedded objects.
export function readCards(buffer, encoding) {
  const view = new DataView(buffer);
  const bytes = new Uint8Array(buffer);
  const sig = String.fromCharCode(...bytes.slice(0, 3));
  if (sig !== 'MGC' && sig !== 'RRG') throw Error('unsupported');
  const start = sig === 'MGC' ? 5 : 9;
  const count = view.getUint16(start - 2, true);
  if (!count || count > 1000 || start + count * 52 > bytes.length) throw Error('unsupported');
  const decoder = new TextDecoder(encoding);
  const read = (offset, length) => decoder.decode(bytes.subarray(offset, offset + length)).split('\0')[0].replace(/\r\n?/g, '\n');
  const cards = [];
  let end = start + count * 52;
  for (let n = 0; n < count; n++) {
    const pos = start + n * 52;
    const block = view.getUint32(pos + 6, true);
    if (block < end || block + 4 > bytes.length) throw Error('unsupported');
    if (view.getUint16(block, true)) throw Error('object');
    const size = view.getUint16(block + 2, true);
    end = block + 4 + size;
    if (size > 4096 || end > bytes.length) throw Error('unsupported');
    cards.push({ title: read(pos + 11, 40), text: read(block + 4, size) });
  }
  return cards;
}
