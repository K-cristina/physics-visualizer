import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * 把 KaTeX 的运行时 ESM、样式与字体复制到构建产物目录。
 * 只使用 Node 内置模块，不新增依赖；产物全部为本地文件，运行时不访问 CDN。
 */
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourceDir = path.join(root, "node_modules", "katex", "dist");
const targetDir = path.join(root, "dist", "vendor", "katex");

const sourceFile = "katex.mjs";
// Some static preview servers only serve .js/.css assets. Keep the original
// .mjs artifact for compatibility and publish an identical .js ESM alias so
// the import map works in both environments.
const assets = [
  { source: sourceFile, target: "katex.mjs" },
  { source: sourceFile, target: "katex.js" },
  { source: "katex.min.css", target: "katex.min.css" },
];

if (!fs.existsSync(path.join(sourceDir, sourceFile))) {
  console.error("copy-katex-assets: 找不到 node_modules/katex/dist/katex.mjs，请先执行 npm ci");
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });
for (const asset of assets) {
  fs.copyFileSync(
    path.join(sourceDir, asset.source),
    path.join(targetDir, asset.target),
  );
}
fs.cpSync(path.join(sourceDir, "fonts"), path.join(targetDir, "fonts"), {
  recursive: true,
  force: true,
});

console.log(
  `copy-katex-assets: 已复制 ${assets.length} 个运行时文件与字体到 ${path.relative(root, targetDir)}`,
);
