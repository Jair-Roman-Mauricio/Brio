const rate = 16000;
const frame = 480; // 30 ms, mono PCM
const noSpeech =
  "No se distingue la voz. Acércate al micrófono y vuelve a intentarlo.";

// Estimate internal quiet stretches. Neither initial setup nor the wait for
// the stop button is counted as a pause. Silence is never a grading criterion.
function analyze(samples) {
  if (!(samples instanceof Float32Array) || samples.length > 301 * rate)
    throw Error("Audio no válido o demasiado largo.");
  if (samples.length < rate) throw Error("Graba al menos un segundo.");
  const levels = [];
  for (let i = 0; i + frame <= samples.length; i += frame) {
    let energy = 0;
    for (let j = i; j < i + frame; j++) energy += samples[j] ** 2;
    if (!Number.isFinite(energy)) throw Error("Audio no válido.");
    levels.push(Math.sqrt(energy / frame));
  }
  const sorted = levels.slice().sort((a, b) => a - b);
  const quantile = (p) => sorted[Math.floor(p * sorted.length)];
  const threshold = Math.max(
    0.002,
    Math.min(quantile(0.9) * 0.2, quantile(0.1) * 3 + 0.002),
  );
  const active = levels.map(
    (v, i) => v > threshold && levels[i + 1] > threshold,
  );
  if (active.filter(Boolean).length < 9) throw Error(noSpeech);
  const pauses = [];
  let end = -1;
  active.forEach((speech, i) => {
    if (!speech) return;
    if (end >= 0 && i - end >= 50)
      pauses.push({
        start: end * 0.03,
        seconds: +(0.03 * (i - end)).toFixed(1),
      });
    end = i + 2;
  });
  return { seconds: Math.round(samples.length / rate), pauses };
}

async function transcribe(resources, samples, model, language, signal) {
  if (
    !["voice", "turbo"].includes(model) ||
    !["es", "en", "auto"].includes(language)
  )
    throw Error("Elige un modelo de voz y un idioma válidos.");
  const stats = analyze(samples);
  const filePath = await resources.requireResource(model);
  signal.throwIfAborted();
  const { initWhisper } = require("@fugood/whisper.node");
  const ctx = await initWhisper({ filePath, useGpu: false });
  try {
    signal.throwIfAborted();
    const job = ctx.transcribeData(samples, {
      language,
      translate: false,
      temperature: 0,
      beamSize: 5,
      tokenTimestamps: true,
      includeTokens: true,
      // Prompt for verbatim speech without supplying an answer or any filler examples.
      ...(language !== "auto" && {
        prompt:
          language === "es"
            ? "Transcripción literal de una explicación oral, con repeticiones y muletillas."
            : "Verbatim explanation including hesitations and repeated words.",
      }),
    });
    const cancel = () => void job.stop().catch(() => {});
    signal.addEventListener("abort", cancel, { once: true });
    try {
      const result = await job.promise;
      if (signal.aborted || result.isAborted)
        throw Error("Transcripción cancelada.");
      const text = result.segments
        .map((s) => s.text.trim())
        .join(" ")
        .trim();
      if (!/\p{L}/u.test(text)) throw Error(noSpeech);
      const tokens = result.segments.flatMap((s) => s.tokens || []);
      for (const pause of stats.pauses) {
        const after = tokens.findIndex(
          (t) => t.t0 >= 1000 * (pause.start + pause.seconds - 0.3),
        );
        if (after > 0)
          pause.before = tokens
            .slice(Math.max(0, after - 9), after)
            .map((t) => t.text)
            .join("")
            .trim()
            .slice(-85);
      }
      return { text, ...stats };
    } finally {
      signal.removeEventListener("abort", cancel);
    }
  } finally {
    await ctx.release();
  }
}
module.exports = { analyze, transcribe };
