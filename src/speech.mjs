// Candidates, not judgments. Expressions such as "o sea" can be legitimate.
export function speechEvidence(text, stats) {
  const counts = new Map();
  const markers =
    /(?<![\p{L}\p{N}])(?:e+h+|e+m+|m{2,}|u+h+|u+m+|estee+|este(?=\s*[,;…])|o\s+sea|digamos(?=\s*[,;…])|a\s+ver(?=\s*[,;…])|eh+m+|you\s+know|i\s+mean)(?![\p{L}\p{N}])/giu;
  for (const hit of text.toLowerCase().matchAll(markers)) {
    const word = hit[0].replace(/\s+/g, " ");
    counts.set(word, (counts.get(word) || 0) + 1);
  }
  const pauses = Array.isArray(stats.pauses) ? stats.pauses : [];
  return {
    seconds: stats.seconds,
    candidates: [...counts].map(([word, count]) => ({ word, count })),
    pauseCount: stats.pauseCount ?? pauses.length,
    pauses: pauses.slice(0, 12).map(({ start, seconds, before }) => ({
      start: Math.round(start * 10) / 10,
      seconds,
      ...(before && text.includes(before) ? { before } : {}),
    })),
  };
}
