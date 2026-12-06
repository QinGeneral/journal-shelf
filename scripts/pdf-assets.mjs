import { cp, mkdir } from "node:fs/promises";
const out = new URL("../public/pdf-assets/", import.meta.url);
await mkdir(out, { recursive: true });
for (const folder of ["cmaps", "standard_fonts"]) {
  await cp(
    new URL("../node_modules/pdfjs-dist/" + folder + "/", import.meta.url),
    new URL(folder + "/", out),
    { recursive: true },
  );
}
