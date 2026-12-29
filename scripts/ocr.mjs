import { gunzipSync } from "node:zlib";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
mkdirSync(".local/tessdata", { recursive: true });
const dest = ".local/tessdata/eng.traineddata";
if (!existsSync(dest))
  writeFileSync(
    dest,
    gunzipSync(
      readFileSync(
        "node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz",
      ),
    ),
  );
