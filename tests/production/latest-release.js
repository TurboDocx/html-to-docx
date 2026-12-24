import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PACKAGE = '@turbodocx/html-to-docx';

const npm = (args) =>
  execFileSync('npm', args, {
    encoding: 'utf8',
    shell: process.platform === 'win32',
    stdio: ['ignore', 'pipe', 'inherit'],
  }).trim();

const installedVersion = (prefix) => {
  const manifest = path.join(prefix, 'node_modules', PACKAGE, 'package.json');
  return fs.existsSync(manifest)
    ? JSON.parse(fs.readFileSync(manifest, 'utf8')).version
    : undefined;
};

/**
 * Jest global setup of the production suites: installs the release npm's `latest` tag names now, in
 * a directory of its own (jest.config.production.mjs maps `latest-release` to it), without running
 * any install script. There is no fallback: without that release there is nothing to compare with,
 * here or in CI, so the run fails instead of skipping.
 * @param {{ rootDir: string }} globalConfig Jest's
 */
const installLatestRelease = ({ rootDir }) => {
  const prefix = path.join(rootDir, 'node_modules/.cache/html-to-docx-production');
  try {
    const version = npm(['view', `${PACKAGE}@latest`, 'version']);
    if (!/^\d+\.\d+\.\d+/.test(version)) throw new Error(`npm answered "${version}"`);
    if (installedVersion(prefix) !== version) {
      fs.rmSync(prefix, { recursive: true, force: true });
      fs.mkdirSync(prefix, { recursive: true });
      try {
        npm([
          'install',
          `${PACKAGE}@${version}`,
          '--prefix',
          prefix,
          '--ignore-scripts',
          '--no-audit',
          '--no-fund',
        ]);
      } catch (error) {
        // Half an install must not pass for a whole one the next time.
        fs.rmSync(prefix, { recursive: true, force: true });
        throw error;
      }
    }
    if (installedVersion(prefix) !== version) throw new Error(`${version} was not installed`);
    process.stdout.write(`\nComparing with ${PACKAGE}@${version}, npm's latest release\n`);
  } catch (error) {
    throw new Error(
      `The production guard needs ${PACKAGE}@latest from npm and could not get it: ${error.message}`,
      { cause: error }
    );
  }
};

export default installLatestRelease;
