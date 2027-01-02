// Ported from Running Dashboard (We Runners, Apache-2.0: github.com/werunners/Running-Dashboard, src/lib/sound.worker.ts).
import { sound } from './sound';
import type { Score } from './sound';

onmessage = (e: MessageEvent<Score>) => { const lr = sound(e.data); postMessage(lr, { transfer: lr.map((v) => v.buffer) }); };
