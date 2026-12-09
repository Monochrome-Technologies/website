import { execFileSync } from 'node:child_process';
import process from 'node:process';

const run = (command, args) => execFileSync(command, args, { stdio: 'inherit' });

const dirtyFiles = execFileSync('git', ['status', '--porcelain'], { encoding: 'utf8' }).trim();
if (dirtyFiles) {
  process.stderr.write(`Refusing to deploy with uncommitted changes:\n${dirtyFiles}\n`);
  process.exit(1);
}

for (const script of ['lint', 'format:check', 'check', 'build']) {
  run('npm', ['run', script]);
}

run('npx', ['wrangler', 'pages', 'deploy', 'dist', '--project-name', 'monochrome-site']);
