import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PrismaClient } from "@prisma/client";
import dotenv from "dotenv";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, "../../../.env") });

const prisma = new PrismaClient();
const DEFAULT_TRACK_ID = "00000000-0000-4000-8000-000000000001";
const DEFAULT_AUDIO_REL_KEY = "defaults/soft-ambient.wav";

/**
 * Generates a lightweight, loopable 12-second warm ambient brown-noise WAV file
 * so the app ships with a working royalty-free default track without external CDNs.
 */
function createWarmAmbientWavBuffer(durationSec = 12, sampleRate = 22050): Buffer {
  const numSamples = durationSec * sampleRate;
  const dataByteLength = numSamples * 2; // 16-bit mono PCM
  const buffer = Buffer.alloc(44 + dataByteLength);

  // RIFF/WAVE header
  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataByteLength, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16); // PCM chunk size
  buffer.writeUInt16LE(1, 20); // PCM format
  buffer.writeUInt16LE(1, 22); // mono
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(sampleRate * 2, 28); // byte rate
  buffer.writeUInt16LE(2, 32); // block align
  buffer.writeUInt16LE(16, 34); // bits per sample
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataByteLength, 40);

  // Deterministic gentle brown noise + soft low harmonic drone
  let seed = 42;
  const nextRand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return (seed / 0xffffffff) * 2 - 1;
  };

  let brown = 0;
  const fadeSamples = Math.floor(sampleRate * 0.5);

  for (let i = 0; i < numSamples; i++) {
    const white = nextRand();
    brown = (brown + 0.02 * white) / 1.02;
    const t = i / sampleRate;
    const drone =
      0.04 * Math.sin(2 * Math.PI * 110 * t) + 0.025 * Math.sin(2 * Math.PI * 164.81 * t);

    // Smooth fade-in and fade-out for seamless looping
    let env = 1;
    if (i < fadeSamples) env = i / fadeSamples;
    else if (i > numSamples - fadeSamples) env = (numSamples - i) / fadeSamples;

    const sample = Math.max(-1, Math.min(1, (brown * 1.8 + drone) * env * 0.45));
    buffer.writeInt16LE(Math.round(sample * 32767), 44 + i * 2);
  }

  return buffer;
}

async function main() {
  const uploadsRoot = path.resolve(
    __dirname,
    "../../../",
    process.env.LOCAL_STORAGE_DIR ?? "./uploads",
  );
  const fullAudioPath = path.join(uploadsRoot, DEFAULT_AUDIO_REL_KEY);
  await fs.mkdir(path.dirname(fullAudioPath), { recursive: true });

  const wavBuffer = createWarmAmbientWavBuffer();
  await fs.writeFile(fullAudioPath, wavBuffer);

  await prisma.musicTrack.upsert({
    where: { id: DEFAULT_TRACK_ID },
    update: {
      title: "Warm Ambient Focus (Default)",
      storageKey: DEFAULT_AUDIO_REL_KEY,
      mimeType: "audio/wav",
      fileSizeBytes: wavBuffer.byteLength,
    },
    create: {
      id: DEFAULT_TRACK_ID,
      userId: null,
      title: "Warm Ambient Focus (Default)",
      sourceType: "default",
      storageKey: DEFAULT_AUDIO_REL_KEY,
      mimeType: "audio/wav",
      fileSizeBytes: wavBuffer.byteLength,
    },
  });

  console.log(`Seeded default ambient focus track at ${fullAudioPath} (${wavBuffer.byteLength} bytes).`);
}

main()
  .catch((err) => {
    console.error("Seed failed:", err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
