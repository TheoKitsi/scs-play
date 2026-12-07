import { bars, scoreStep, tempi, voices } from '../js/musicScore.js';
import fs from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { createRequire } from 'node:module';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);
function loadMp3Encoder() {
  try {
    const bundlePath = require.resolve('lamejs/lame.all.js');
    const lameBundleSource = readFileSync(bundlePath, 'utf8');
    const lameBundleContext = {};
    vm.createContext(lameBundleContext);
    vm.runInContext(lameBundleSource, lameBundleContext);
    const encoder = lameBundleContext?.lamejs?.Mp3Encoder;
    if (typeof encoder !== 'function') {
      throw new Error('Mp3Encoder missing from lamejs bundle');
    }
    return encoder;
  } catch (error) {
    throw new Error(`Unable to load lamejs encoder: ${error.message}`);
  }
}

const Mp3Encoder = loadMp3Encoder();

const SAMPLE_RATE = 44100;
const BIT_RATE = 128;

const MUSIC_DIR = path.resolve(__dirname, '../audio/music');

function toInt16(floatArray) {
  const output = new Int16Array(floatArray.length);
  for (let i = 0; i < floatArray.length; i++) {
    const sample = Math.max(-1, Math.min(1, floatArray[i]));
    output[i] = sample < 0 ? sample * 32768 : sample * 32767;
  }
  return output;
}

async function writeMp3(filePath, buffer) {
  const encoder = new Mp3Encoder(2, SAMPLE_RATE, BIT_RATE);
  const left = toInt16(buffer.left);
  const right = toInt16(buffer.right);
  const chunks = [];
  for (let i = 0; i < left.length; i += 1152) {
    const block = encoder.encodeBuffer(left.subarray(i, i + 1152), right.subarray(i, i + 1152));
    if (block.length > 0) chunks.push(Buffer.from(block));
  }
  const end = encoder.flush();
  if (end.length > 0) chunks.push(Buffer.from(end));
  await fs.writeFile(filePath, Buffer.concat(chunks));
}

// Wrap the tails across the loop boundary. The last garden note should
// already be ringing underneath the first bar, even on a short loop.
function render(mode) {
  const eighth = 30 / tempi[mode];
  const frames = Math.round(bars * 8 * eighth * SAMPLE_RATE);
  const left = new Float32Array(frames), right = new Float32Array(frames);
  for (let step = 0; step < bars * 8; step++) {
    const start = Math.round(step * eighth * SAMPLE_RATE);
    scoreStep(mode, step, (voice, note, volume, pan) => {
      const { attack, partials } = voices[voice];
      const pitch = 440 * 2 ** ((note - 69) / 12);
      for (const [ratio, level, decay] of partials) {
        const samples = Math.ceil((attack + decay * 5) * SAMPLE_RATE);
        const radians = 2 * Math.PI * pitch * ratio / SAMPLE_RATE;
        const leftGain = volume * level * Math.sqrt((1 - pan) / 2);
        const rightGain = volume * level * Math.sqrt((1 + pan) / 2);
        for (let i = 0; i < samples; i++) {
          const t = i / SAMPLE_RATE;
          const envelope = t < attack ? t / attack : Math.exp(-(t - attack) / decay);
          const sample = Math.sin(i * radians) * envelope * Math.min(1, (samples - i) / 128);
          const j = (start + i) % frames;
          left[j] += sample * leftGain;
          right[j] += sample * rightGain;
        }
      }
    });
  }
  return {left,right};
}

for (const mode of Object.keys(tempi)) {
  await writeMp3(path.join(MUSIC_DIR, `${mode}.mp3`), render(mode));
  console.log(`${mode}: ${bars} bars at ${tempi[mode]} BPM`);
}
await fs.writeFile(path.join(MUSIC_DIR, 'tracks.json'), JSON.stringify({tracks:Object.keys(tempi)}, null, 2) + '\n');
