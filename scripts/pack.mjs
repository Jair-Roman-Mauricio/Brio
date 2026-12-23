import path from "node:path";
import { createRequire } from "node:module";
const require = createRequire(import.meta.url);
import { packager } from "@electron/packager";
import fs from "node:fs";
import { execFileSync } from "node:child_process";
const p = JSON.parse(fs.readFileSync("package.json"));
const temp = fs.mkdtempSync("bundle-");
for (const f of ["dist", "main.cjs", "preload.cjs", "desktop"])
  fs.cpSync(f, temp + "/" + f, { recursive: true });
const licenses = [
  "react",
  "react-dom",
  "lucide-react",
  "@fontsource-variable/nunito",
  "pdfjs-dist",
  "scheduler",
  "fflate",
]
  .map(
    (n) => n + "\n" + fs.readFileSync("node_modules/" + n + "/LICENSE", "utf8"),
  )
  .join("\n\n");
fs.writeFileSync(temp + "/NOTICE.txt", licenses);
fs.writeFileSync(
  temp + "/package.json",
  JSON.stringify({ ...p, devDependencies: undefined, scripts: undefined }),
);
// Solo módulos de ejecución del sistema que realiza la compilación.
const npm = process.env.npm_execpath;
const args = ["ls", "--all", "--omit=dev", "--parseable"];
const entries = execFileSync(
  npm ? process.execPath : "npm",
  npm ? [npm, ...args] : args,
  { encoding: "utf8" },
)
  .trim()
  .split(/\r?\n/);
for (const dir of entries.slice(1)) {
  const rel = path.relative(process.cwd(), dir);
  if (!rel.startsWith("node_modules" + path.sep))
    throw Error("Dependencia externa: " + rel);
  fs.cpSync(dir, path.join(temp, rel), { recursive: true });
}
if (process.platform !== "win32") {
  for (const tool of ["ffmpeg", "ffprobe"]) {
    const toolPath = require("@" + tool + "-installer/" + tool).path;
    fs.chmodSync(
      path.join(temp, path.relative(process.cwd(), toolPath)),
      0o755,
    );
  }
}
const resources = fs
  .readdirSync("resources")
  .filter(
    (name) =>
      name.endsWith("LICENSE") ||
      (name === "recognize" && process.platform === "darwin") ||
      (name === "ggml-small-q5_1.bin" && process.env.BRIO_EMBED_SPEECH === "1"),
  )
  .map((name) => path.resolve("resources", name));
try {
  const [dir] = await packager({
    dir: temp,
    name: "Brio",
    appBundleId: "local.brio.estudio",
    appVersion: p.version,
    ...(process.platform === "darwin" && {
      extendInfo: {
        NSMicrophoneUsageDescription:
          "Brío usa el micrófono para transcribir tu autoexplicación en este equipo cuando eliges grabar.",
      },
    }),
    platform: process.platform,
    arch: process.arch,
    electronVersion: JSON.parse(
      fs.readFileSync("node_modules/electron/package.json"),
    ).version,
    electronZipDir: process.env.ELECTRON_ZIPS,
    icon: process.platform === "darwin" ? "art/Brio.icns" : undefined,
    out: "release",
    overwrite: true,
    asar: false,
    extraResource: resources,
    prune: false,
  });
  if (process.platform === "darwin") {
    const target = dir + "/Brio.app";
    execFileSync("codesign", ["--deep", "--force", "--sign", "-", target]);
    execFileSync("codesign", ["--verify", "--deep", "--strict", target]);
  }
  console.log(dir);
} finally {
  fs.rmSync(temp, { recursive: true, force: true });
}
