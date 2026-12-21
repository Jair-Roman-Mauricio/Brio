const { execFileSync } = require("node:child_process");
const assert = require("node:assert/strict");
for (const tool of ["ffmpeg", "ffprobe"]) {
  const file = require("@" + tool + "-installer/" + tool).path;
  assert.match(
    execFileSync(file, ["-version"], { encoding: "utf8" }),
    /version/,
  );
}
assert.equal(typeof require("tesseract.js").createWorker, "function");
assert.equal(typeof require("@fugood/whisper.node").initWhisper, "function");
require.resolve(
  "@fugood/node-whisper-" + process.platform + "-" + process.arch,
);
console.log("OK", process.platform, process.arch);
