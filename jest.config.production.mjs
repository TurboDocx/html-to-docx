// The suites that need the release in production, from npm: `npm run test:production`.
import baseConfig from './jest.config.js';

const { coverageThreshold, ...base } = baseConfig;

// Where tests/production/latest-release.js installs it, before any suite is loaded.
const release =
  '<rootDir>/node_modules/.cache/html-to-docx-production/node_modules/@turbodocx/html-to-docx';

const config = {
  ...base,
  testMatch: ['**/tests/production/*.test.js'],
  testPathIgnorePatterns: ['/node_modules/'],
  globalSetup: '<rootDir>/tests/production/latest-release.js',
  moduleNameMapper: { '^latest-release(/package\\.json)?$': `${release}$1` },
};

export default config;
