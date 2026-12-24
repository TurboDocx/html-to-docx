import HTMLtoDOCX from '../index';
import knownViolations from './fixtures/production-guard/known-violations';
import { structuralViolations } from './helpers/ooxml-structure';

describe('the structural faults this converter is known to write', () => {
  it.each(knownViolations.map((violation) => [violation.rule, violation]))(
    'still writes: %s',
    async (rule, { html, options = {} }) => {
      const violations = await structuralViolations(await HTMLtoDOCX(html, null, options));
      // Fixed? Then delete its entry in fixtures/production-guard/known-violations.js.
      expect(violations.map((violation) => violation.rule)).toContain(rule);
    }
  );
});
