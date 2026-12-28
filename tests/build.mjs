// Jednorazowe pakowanie bibliotek oraz samodzielnego demo do otwierania z dysku.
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
const script = src => "<script>\n"+read(src).replace(/<\/script/gi,"<\\/script")+"\n</script>";
const page = read("index.html")
  .replace('<html lang="pl">','<html lang="pl" data-demo>')
  .replace(/<link rel="(manifest|icon|apple-touch-icon)"[^>]*>/g,"")
  .replace(/<link rel="stylesheet" href="([^"]+)">/g,(_,src)=>"<style>"+read(src)+"</style>")
  .replace(/<script src="([^"]+)"><\/script>/g,(_,src)=>script(src))
  .replace("</body>",()=>script("tests/demo.js")+"</body>");
writeFileSync("tests/demo.html","<!-- Plik generowany przez tests/build.mjs -->\n"+page);
