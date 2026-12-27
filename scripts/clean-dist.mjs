import { existsSync, readdirSync, lstatSync, unlinkSync, rmdirSync } from 'node:fs';
import { join } from 'node:path';

function removeTree(dir) {
  if (!existsSync(dir)) return;
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (lstatSync(full).isDirectory()) {
      removeTree(full);
    } else {
      unlinkSync(full);
    }
  }
  rmdirSync(dir);
}

removeTree('dist');
