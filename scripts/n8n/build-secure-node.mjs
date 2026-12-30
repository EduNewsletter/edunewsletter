#!/usr/bin/env node
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';
import standaloneCode from 'ajv/dist/standalone/index.js';
import { build } from 'esbuild';

const output = process.argv[2];
if (!output) throw new Error('Verwendung: node scripts/n8n/build-secure-node.mjs <neues-ausgabeverzeichnis>');
const root = new URL('../../', import.meta.url);
const directory = resolve(output);
await mkdir(directory, { recursive: false, mode: 0o700 });
const ajv = new Ajv2020({ allErrors: true, strictTypes: false, code: { source: true } });
addFormats(ajv);
const schema = JSON.parse(await readFile(new URL('schemas/newsletter-issue.schema.json', root), 'utf8'));
const compiled = standaloneCode(ajv, ajv.compile(schema));
const bundle = await build({ stdin: { contents: compiled, resolveDir: resolve('.'), sourcefile: 'generated-validator.cjs' }, bundle: true, write: false, format: 'iife', globalName: 'EduPublishingValidate', platform: 'node', target: 'node22', minify: true });
const semantic = await readFile(new URL('scripts/n8n/snapshot-validation.js', root), 'utf8');
await writeFile(resolve(directory, 'publishing-validation.cjs'), `${bundle.outputFiles[0].text}\n${semantic}\nmodule.exports = { publishingValidationErrors };\n`, { flag: 'wx' });
await copyFile(new URL('scripts/n8n/atomic-release.cjs', root), resolve(directory, 'atomic-release.cjs'));
await copyFile(new URL('scripts/n8n/secure-release-node.cjs', root), resolve(directory, 'EduAtomicRelease.node.js'));
await writeFile(resolve(directory, 'package.json'), JSON.stringify({ name: 'n8n-nodes-edunewsletter-atomic-release', version: '0.1.0', private: true, n8n: { n8nNodesApiVersion: 1, nodes: ['EduAtomicRelease.node.js'] }, dependencies: { mongodb: '7.5.0' } }, null, 2));
console.log('Knotenpaket erzeugt; MongoDB-Treiber muss im Paketverzeichnis installiert werden.');
