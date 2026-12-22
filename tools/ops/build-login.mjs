import { cpSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const dest = fileURLToPath(new URL('../../.ops-login/ops/',import.meta.url));
rmSync(dest,{recursive:true,force:true});
mkdirSync(dest,{recursive:true});
cpSync(fileURLToPath(new URL('../../.ops-build/',import.meta.url)),dest,{recursive:true});
