import {eraAuthorized} from "./helpers/era-preservation.js";
import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync} from 'node:fs';import {createHash} from 'node:crypto';
test('arena lighting and slide changes preserve supplied assets, Titan combat rules, world storage and Overworld rendering',()=>{
 const files=JSON.parse(readFileSync(new URL('../reference/arena-lighting-preserved-2.31.0.json',import.meta.url)));
 assert.ok(Object.keys(files).length>100);
 for(const[name,hash]of Object.entries(files).filter(([n])=>!eraAuthorized.has(n)))assert.equal(createHash('sha256').update(readFileSync(new URL('../'+name,import.meta.url))).digest('hex'),hash,name);
});
