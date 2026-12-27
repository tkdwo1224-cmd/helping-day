import { build } from "esbuild";
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
rmSync("www", { recursive: true, force: true }); mkdirSync("www");
await build({ entryPoints: ["src/app.js"], bundle: true, minify: true, format: "iife", target: "chrome100", charset: "utf8", outfile: "www/app.js" });
for (const f of ["index.html", "app.css"]) cpSync(`src/${f}`, `www/${f}`);
// 설치 없이 브라우저로 열어보는 한 파일짜리 미리보기
if (process.argv.includes("--preview")) {
  const js = readFileSync("www/app.js", "utf8").replaceAll("</script", "<\\/script"), css = readFileSync("src/app.css", "utf8");
  writeFileSync("preview.html", readFileSync("src/index.html", "utf8").replace('<link rel="stylesheet" href="app.css">', () => `<style>${css}</style>`).replace('<script src="app.js"></script>', () => `<script>${js}</script>`));
}
