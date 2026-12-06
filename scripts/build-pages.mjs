import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';

const root = process.cwd();
const apiDir = path.join(root, 'apps', 'web', 'src', 'app', 'api');
const stashDir = path.join(root, '.tmp-pages-api-stash');
const outDir = path.join(root, 'apps', 'web', 'out');
const basePath = process.env.NEXT_PUBLIC_BASE_PATH ?? '/gdid';

if (fs.existsSync(stashDir)) {
  throw new Error(`Unexpected stash directory already exists at ${stashDir}`);
}

let moved = false;
try {
  if (fs.existsSync(apiDir)) {
    fs.renameSync(apiDir, stashDir);
    moved = true;
  }
  fs.rmSync(path.join(root, 'apps', 'web', '.next'), { recursive: true, force: true });
  fs.rmSync(outDir, { recursive: true, force: true });

  execSync('npm --workspace=@bravo/web run build', {
    cwd: root,
    stdio: 'inherit',
    env: {
      ...process.env,
      NEXT_PUBLIC_STATIC_PREVIEW: '1',
      NEXT_PUBLIC_BASE_PATH: basePath,
    },
  });

  // Ensure GitHub Pages serves _next/ static assets without Jekyll interference
  fs.writeFileSync(path.join(outDir, '.nojekyll'), '');
  console.log(`\n[BRAVO Pages] Static preview exported cleanly to ${outDir} (basePath="${basePath}")`);
} finally {
  if (moved && fs.existsSync(stashDir)) {
    fs.renameSync(stashDir, apiDir);
  }
}
