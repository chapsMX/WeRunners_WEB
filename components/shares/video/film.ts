// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/three/film.ts).
// Turns the shared video into a file. Every frame is drawn on its own, so a slow computer takes longer but loses none.
import { FPS, T } from './flow';
import { mp4 } from './mp4';
import type { Sample, Sound, Track } from './mp4';
import { paintWords } from './overlay';
import type { Words } from './overlay';
import { RATE } from './sound';
import type { Score } from './sound';
import type { FlowStage } from './scene';

/** Thin lines of light on a dark map need this much, or they turn into blocks. */
const BITS = 12e6;
async function codecFor(size: { width: number; height: number }): Promise<VideoEncoderConfig | null> {
  if (typeof VideoEncoder === 'undefined') return null;
  for (const codec of ['avc1.640028', 'avc1.4d0028', 'avc1.42e028']) {
    const config: VideoEncoderConfig = { codec, ...size, framerate: FPS, bitrate: BITS, avc: { format: 'avc' } };
    if ((await VideoEncoder.isConfigSupported(config).catch(() => null))?.supported) return config;
  }
  return null;
}
/** The browser has no way to write H.264. */
export class NoEncoder extends Error {}

const CODES = { primaries: { bt709: 1, bt470bg: 5, smpte170m: 6 }, transfer: { bt709: 1, smpte170m: 6, 'iec61966-2-1': 13 }, matrix: { rgb: 0, bt709: 1, bt470bg: 5, smpte170m: 6 } } as Record<string, Record<string, number>>;
function colorOf(c?: VideoColorSpaceInit): Track['color'] {
  const primaries = CODES.primaries[c?.primaries ?? ''], transfer = CODES.transfer[c?.transfer ?? ''], matrix = CODES.matrix[c?.matrix ?? ''];
  return primaries == null || transfer == null || matrix == null ? undefined : { primaries, transfer, matrix, full: !!c?.fullRange };
}
const bytes = (b: AllowSharedBufferSource) => (ArrayBuffer.isView(b) ? new Uint8Array(b.buffer, b.byteOffset, b.byteLength) : new Uint8Array(b)).slice();
/** Lets the page breathe. Timers would slow down to one a second in a tab left behind. */
const breathe = () => new Promise<void>((ok) => { const c = new MessageChannel(); c.port1.onmessage = () => { c.port1.close(); ok(); }; c.port2.postMessage(0); });

/** The sound effects, compressed. Null where the browser cannot write AAC: the video is then silent. */
async function heard(score: Score, signal: AbortSignal): Promise<Sound | null> {
  const config: AudioEncoderConfig = { codec: 'mp4a.40.2', sampleRate: RATE, numberOfChannels: 2, bitrate: 192000 };
  if (typeof AudioEncoder === 'undefined' || !(await AudioEncoder.isConfigSupported(config).catch(() => null))?.supported) return null;
  const worker = new Worker(new URL('./sound.worker.ts', import.meta.url), { type: 'module' }), stop = () => worker.terminate();
  try {
    const [l, r] = await new Promise<Float32Array<ArrayBuffer>[]>((ok, no) => { worker.onmessage = (e) => ok(e.data); worker.onerror = (e) => no(new Error(e.message || 'sound')); signal.addEventListener('abort', () => no(signal.reason), { once: true }); worker.postMessage(score); });
    const packets: Uint8Array[] = [], SIZE = 1024; let setup: Uint8Array | null = null, broken: unknown = null;
    const encoder = new AudioEncoder({ error: (e) => { broken = e; }, output: (chunk, meta) => { if (meta?.decoderConfig?.description) setup = bytes(meta.decoderConfig.description); const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data); packets.push(data); } });
    encoder.configure(config);
    // It goes on into the start again for a moment, so nothing is missing at the end.
    for (let i = 0; i < l.length + SIZE * 4; i += SIZE) { const data = new Float32Array(SIZE * 2); for (let j = 0; j < SIZE; j++) { data[j] = l[(i + j) % l.length]; data[SIZE + j] = r[(i + j) % r.length]; } const a = new AudioData({ format: 'f32-planar', sampleRate: RATE, numberOfFrames: SIZE, numberOfChannels: 2, timestamp: Math.round((i * 1e6) / RATE), data }); encoder.encode(a); a.close(); }
    await encoder.flush(); encoder.close(); if (broken || !setup) throw broken ?? new Error('no sound setup');
    return { rate: RATE, setup, packets, skip: SKIP };
  } catch (e) { if (!signal.aborted) console.warn(e); return null; } finally { stop(); }
}
/** Samples of silence that AAC encoders put first. */
const SKIP = 2112;

/** Draws the video on `canvas` as it is made, and returns the file. */
export async function film(stage: FlowStage, words: Words, canvas: HTMLCanvasElement, signal: AbortSignal, onProgress: (part: number) => void): Promise<{ file: Blob; silent: boolean }> {
  const size = { width: canvas.width, height: canvas.height }, config = await codecFor(size); if (!config) throw new NoEncoder(); signal.throwIfAborted();
  const { heat } = stage.flow, music = heard({ heat: heat.filter((_, i) => i % 5 === 0), marks: stage.stops().map((m) => ({ t: m.t, best: m === stage.flow.best })) }, signal);
  const samples: Sample[] = []; let setup: Uint8Array | null = null, color: Track['color'], broken: unknown = null;
  const encoder = new VideoEncoder({
    error: (e) => { broken = e; },
    output: (chunk, meta) => { const c = meta?.decoderConfig, data = new Uint8Array(chunk.byteLength); if (c?.description) { setup = bytes(c.description); color = colorOf(c.colorSpace); } chunk.copyTo(data); samples.push({ data, shown: Math.round((chunk.timestamp * FPS) / 1e6), key: chunk.type === 'key' }); },
  });
  try {
    encoder.configure(config);
    // Kept in memory instead of on the graphics card: the encoder reads every frame, and that was twenty times slower from there.
    const g = canvas.getContext('2d', { alpha: false, willReadFrequently: true })!, frames = Math.round(T * FPS);
    for (let i = 0; i < frames; i++) {
      paintWords(g, words, stage.draw(g, i / FPS, i, true));
      const frame = new VideoFrame(canvas, { timestamp: Math.round((i * 1e6) / FPS), duration: Math.round(1e6 / FPS) }); encoder.encode(frame, { keyFrame: i % (FPS * 2) === 0 }); frame.close();
      do { await breathe(); signal.throwIfAborted(); if (broken) throw broken; } while (encoder.encodeQueueSize > 4);
      onProgress((i + 1) / frames);
    }
    await encoder.flush(); const sound = await music; signal.throwIfAborted(); if (broken || !setup) throw broken ?? new Error('no decoder setup');
    return { file: new Blob([mp4({ ...size, fps: FPS, setup, samples, color, sound: sound ?? undefined }) as BlobPart], { type: 'video/mp4' }), silent: !sound };
  } finally { if (encoder.state !== 'closed') encoder.close(); }
}
