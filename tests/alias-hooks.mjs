// Hooks de resolução para os testes: "@/x" -> src/x e imports sem extensão -> .ts
import { existsSync } from "node:fs";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const srcDir = path.resolve(fileURLToPath(new URL("../src/", import.meta.url)));

function withTs(base) {
  for (const c of [base, `${base}.ts`, `${base}.tsx`, path.join(base, "index.ts")]) {
    if (existsSync(c) && !c.endsWith(path.sep) && (c.endsWith(".ts") || c.endsWith(".tsx") || c.endsWith(".mjs") || c.endsWith(".js"))) return c;
  }
  return null;
}

export async function resolve(specifier, context, next) {
  if (specifier.startsWith("@/")) {
    const file = withTs(path.join(srcDir, specifier.slice(2)));
    if (file) return next(pathToFileURL(file).href, context);
  }
  if ((specifier.startsWith("./") || specifier.startsWith("../")) && context.parentURL?.startsWith("file:")) {
    const base = path.resolve(path.dirname(fileURLToPath(context.parentURL)), specifier);
    if (!path.extname(base)) {
      const file = withTs(base);
      if (file) return next(pathToFileURL(file).href, context);
    }
  }
  return next(specifier, context);
}
