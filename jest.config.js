module.exports = {
  testEnvironment: 'node',
  testMatch: ['**/tests/**/*.test.js'],
  // These compare with the release on npm: jest.config.production.mjs.
  testPathIgnorePatterns: ['/node_modules/', '/tests/production/'],
  setupFilesAfterEnv: ['<rootDir>/tests/helpers/check-every-document.js'],
  collectCoverageFrom: ['index.js', 'src/**/*.js'],
  // What the tests reach today; raise it when they reach more, never lower it. No input was found
  // that reaches the rest. Only a run of the whole suite passes it.
  coverageThreshold: {
    global: { statements: 98.4, branches: 94.4, functions: 99.5, lines: 98.5 },
  },
  coverageDirectory: 'coverage',
  coverageReporters: ['text', 'lcov', 'html'],
  verbose: true,
  transform: {
    '^.+\\.js$': 'babel-jest',
  },
  moduleFileExtensions: ['js', 'json'],
  testTimeout: 10000,
};
