// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/lib/mp4.ts).
/** Just enough MP4 to hold one H.264 track and one of AAC, with the index first so it plays while it loads. */
export interface Sample { data: Uint8Array; /** Frame number on screen. The samples themselves come in decoding order. */ shown: number; key: boolean }
export interface Track { width: number; height: number; fps: number; /** The decoder's setup (avcC), as the encoder gives it. */ setup: Uint8Array; samples: Sample[]; color?: { primaries: number; transfer: number; matrix: number; full: boolean }; sound?: Sound }
export interface Sound { rate: number; /** The decoder's setup (AudioSpecificConfig), as the encoder gives it. */ setup: Uint8Array; /** 1024 samples each, in stereo. */ packets: Uint8Array[]; /** Samples the encoder adds before the first one. */ skip: number }

type Part = Uint8Array | number[];
const u16 = (v: number) => [(v >>> 8) & 255, v & 255], u32 = (v: number) => [(v >>> 24) & 255, (v >>> 16) & 255, (v >>> 8) & 255, v & 255], zeros = (n: number): number[] => new Array(n).fill(0);
function join(parts: Part[]) { const out = new Uint8Array(parts.reduce((s, p) => s + p.length, 0)); let at = 0; for (const p of parts) { out.set(p, at); at += p.length; } return out; }
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const box = (type: string, ...parts: Part[]) => join([u32(8 + parts.reduce((s, p) => s + p.length, 0)), ascii(type), ...parts]);
const full = (type: string, version: number, flags: number, ...parts: Part[]) => box(type, [version, ...u32(flags).slice(1)], ...parts);
const table = (rows: number[][]) => join([u32(rows.length), ...rows.map((r) => r.flatMap(u32))]);
const MATRIX = [0x10000, 0, 0, 0, 0x10000, 0, 0, 0, 0x40000000].flatMap(u32), TICKS = 100;

export function mp4({ width, height, fps, setup, samples, color, sound }: Track): Uint8Array {
  const n = samples.length, scale = fps * TICKS, length = n * TICKS, keys = samples.flatMap((s, i) => (s.key ? [[i + 1]] : [])), shifts = samples.map((s, i) => (s.shown - i) * TICKS);
  const colr = color ? box('colr', ascii('nclx'), u16(color.primaries), u16(color.transfer), u16(color.matrix), [color.full ? 128 : 0]) : [];
  const avc1 = box('avc1', zeros(6), u16(1), zeros(16), u16(width), u16(height), u32(0x480000), u32(0x480000), zeros(4), u16(1), zeros(32), u16(24), u16(0xffff), box('avcC', setup), colr);
  const listed = (setup: Part, timing: Part[], sizes: number[], from: number) => box('stbl', full('stsd', 0, 0, u32(1), setup), ...timing, full('stsc', 0, 0, table([[1, sizes.length, 1]])), full('stsz', 0, 0, u32(0), table(sizes.map((v) => [v]))), full('stco', 0, 0, table([[from]])));
  const track = (id: number, volume: number, w: number, h: number, edits: Part, time: number, long: number, kind: string, name: string, head: Part, index: Part) => box('trak', full('tkhd', 0, 3, zeros(8), u32(id), zeros(4), u32(length), zeros(12), u16(volume), zeros(2), MATRIX, u32(w * 65536), u32(h * 65536)), edits,
    box('mdia', full('mdhd', 0, 0, zeros(8), u32(time), u32(long), u16(0x55c4), zeros(2)), full('hdlr', 0, 0, zeros(4), ascii(kind), zeros(12), ascii(`${name}\0`)), box('minf', head, box('dinf', full('dref', 0, 0, u32(1), full('url ', 0, 1))), index)));
  const picture = (from: number) => track(1, 0, width, height, [], scale, length, 'vide', 'Video', full('vmhd', 0, 1, zeros(8)),
    listed(avc1, [full('stts', 0, 0, table([[n, TICKS]])), shifts.some(Boolean) ? full('ctts', 1, 0, table(shifts.map((s) => [1, s]))) : [], full('stss', 0, 0, table(keys))], samples.map((s) => s.data.length), from));
  const heard = (s: Sound, from: number) => {
    const tag = (id: number, ...p: Part[]) => { const d = join(p); return join([[id, d.length], d]); }, esds = full('esds', 0, 0, tag(3, u16(2), [0], tag(4, [0x40, 0x15, 0, 0, 0], u32(0), u32(0), tag(5, s.setup)), tag(6, [2])));
    const mp4a = box('mp4a', zeros(6), u16(1), zeros(8), u16(2), u16(16), zeros(4), u32(s.rate * 65536), esds), edits = box('edts', full('elst', 0, 0, u32(1), u32(length), u32(s.skip), u32(0x10000)));
    return track(2, 0x100, 0, 0, edits, s.rate, s.packets.length * 1024, 'soun', 'Sound', full('smhd', 0, 0, zeros(4)), listed(mp4a, [full('stts', 0, 0, table([[s.packets.length, 1024]]))], s.packets.map((p) => p.length), from));
  };
  // The sound goes first: it is small, and players want both at hand.
  const all = (list: Uint8Array[]) => list.reduce((s, x) => s + x.length, 0), quiet = sound ? all(sound.packets) : 0;
  const moov = (from: number) => box('moov', full('mvhd', 0, 0, zeros(8), u32(scale), u32(length), u32(0x10000), u16(0x100), zeros(10), MATRIX, zeros(24), u32(sound ? 3 : 2)), picture(from + quiet), sound ? heard(sound, from) : []);
  const ftyp = box('ftyp', ascii('isom'), u32(512), ascii('isomiso2avc1mp41')), size = quiet + all(samples.map((s) => s.data)), from = ftyp.length + moov(0).length + 8;
  return join([ftyp, moov(from), u32(size + 8), ascii('mdat'), ...(sound?.packets ?? []), ...samples.map((s) => s.data)]);
}
