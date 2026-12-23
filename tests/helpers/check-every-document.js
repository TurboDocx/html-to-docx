/**
 * Checks the structure of every document any suite converts (see ooxml-structure.js), after the test
 * that converted it. Jest loads this before each suite: `setupFilesAfterEnv` in jest.config.js.
 *
 * The faults the converter already has are listed in ../fixtures/production-guard/known-violations.js.
 */
import knownViolations from '../fixtures/production-guard/known-violations';
import { structuralViolations } from './ooxml-structure';

const mockDocuments = [];
const knownRules = new Set(knownViolations.map(({ rule }) => rule));

jest.mock('../../index', () => {
  const actual = jest.requireActual('../../index');
  return {
    __esModule: true,
    ...actual,
    default: async (...input) => {
      const document = await actual.default(...input);
      mockDocuments.push(document);
      return document;
    },
  };
});

// eslint-disable-next-line jest/require-top-level-describe -- it is for every suite
afterEach(async () => {
  const documents = mockDocuments.splice(0);
  const violations = await Promise.all(
    documents.map(async (document) =>
      structuralViolations(Buffer.isBuffer(document) ? document : await document.arrayBuffer())
    )
  );
  const unknown = violations.flat().filter(({ rule }) => !knownRules.has(rule));
  if (unknown.length > 0) {
    throw new Error(`Invalid document structure:\n${JSON.stringify(unknown, null, 2)}`);
  }
});
