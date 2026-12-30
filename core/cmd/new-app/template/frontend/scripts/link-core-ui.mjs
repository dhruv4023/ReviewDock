// Links core-ui/ to the UI library inside the Go module "core", so frontend and
// backend always use the same version. Runs before every dev and build.
import { execFileSync } from 'node:child_process';
import { rmSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';

const module = 'github.com/dhruv4023/ReviewDock/core';
const go = (...args) => execFileSync('go', args, { encoding: 'utf8' }).trim();
const find = () => go('list', '-m', '-f', '{{.Dir}}', module);

let dir = find();
if (!dir) {
  go('mod', 'download', module);
  dir = find();
}
rmSync('core-ui', { force: true, recursive: true }); // removes the link, not its target
symlinkSync(join(dir, 'ui'), 'core-ui', 'junction');
