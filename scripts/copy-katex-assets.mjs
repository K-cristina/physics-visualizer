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

const files = ["katex.mjs", "katex.min.css"];

if (!fs.existsSync(path.join(sourceDir, "katex.mjs"))) {
  console.error("copy-katex-assets: 找不到 node_modules/katex/dist/katex.mjs，请先执行 npm ci");
  process.exit(1);
}

fs.mkdirSync(targetDir, { recursive: true });
for (const file of files) {
  fs.copyFileSync(path.join(sourceDir, file), path.join(targetDir, file));
}
fs.cpSync(path.join(sourceDir, "fonts"), path.join(targetDir, "fonts"), {
  recursive: true,
  force: true,
});

console.log(
  `copy-katex-assets: 已复制 ${files.length} 个运行时文件与字体到 ${path.relative(root, targetDir)}`,
);
