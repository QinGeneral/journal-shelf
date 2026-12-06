import { cp, mkdir } from "node:fs/promises";
const out = new URL("../public/pdf-assets/", import.meta.url);
await mkdir(out, { recursive: true });
await cp(new URL("../node_modules/pdfjs-dist/LICENSE", import.meta.url), new URL("PDFjs-LICENSE.txt", out));
await cp(new URL("../node_modules/epubjs/license", import.meta.url), new URL("epubjs-LICENSE.txt", out));
for (const folder of ["cmaps", "standard_fonts"]) {
  await cp(
    new URL("../node_modules/pdfjs-dist/" + folder + "/", import.meta.url),
    new URL(folder + "/", out),
    { recursive: true },
  );
}
