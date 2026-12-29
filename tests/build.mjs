// Pakowanie bibliotek mapy do pracy lokalnej.
import { buildSync } from "esbuild";
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("../",import.meta.url)));
const read = path => readFileSync(path,"utf8");
const options = {absWorkingDir:process.cwd(),bundle:true, format:"iife", target:"es2022", minify:true, write:false,
  legalComments:"inline", define:{"import.meta.url":"location.href"}};
const bundle = (entry, extra={}) => buildSync({...options, entryPoints:[entry], ...extra}).outputFiles[0].text;
const worker = bundle("maplibre/maplibre-gl-worker.mjs");
const main = bundle("maplibre/maplibre-gl.mjs",{globalName:"maplibregl"});
// Bez importu modułów z file://. Worker i kod główny pochodzą z tej samej wersji.
writeFileSync("maplibre/local.js","/*!\n"+read("maplibre/LICENSE.txt")+"\n*/\n"+main+
  'maplibregl.setWorkerUrl(URL.createObjectURL(new Blob(['+JSON.stringify(worker)+'],{type:"text/javascript"})));\n');
