import { build } from 'esbuild';
import { mkdir, copyFile } from 'node:fs/promises';
await mkdir('public/vendor',{recursive:true});
await build({entryPoints:['client/import-parser.mjs'],bundle:true,format:'esm',platform:'browser',target:['chrome110','safari16'],outfile:'public/vendor/import-parser.js',minify:true});
await copyFile('node_modules/pdfjs-dist/legacy/build/pdf.worker.min.mjs','public/vendor/pdf.worker.min.mjs');
