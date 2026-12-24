import intendedDifferences from '../fixtures/production-guard/intended-differences';
import { RELEASE, covers, documents, releaseAsIntended } from './cases';

/**
 * The intended differences that are none, because the release in production writes the same by now.
 * A suite of its own: publishing a release makes its entries stale at once, and that says nothing
 * about the documents of the branch that happens to run next.
 */

const FILE = 'tests/fixtures/production-guard/intended-differences.js';

const staleDifferences = async () => {
  const named = documents.filter(([name]) =>
    intendedDifferences.some((difference) => covers(difference, name))
  );
  const uses = await Promise.all(
    named.map(async ([name, entry]) => {
      const { used } = await releaseAsIntended({ name, entry });
      return { name, used };
    })
  );
  return intendedDifferences.flatMap((difference) => {
    const { reason, cases, part } = difference;
    const names = uses.filter(({ used }) => used.includes(difference)).map(({ name }) => name);
    if (names.length === 0) {
      // Entries may share a reason: the part and the cases tell them apart.
      return [`Delete the entry "${reason}" for ${part} of ${cases} from ${FILE}`];
    }
    if (cases instanceof RegExp) return [];
    return cases
      .filter((name) => !names.includes(name))
      .map((name) => `Delete the case "${name}" of the entry "${reason}" from ${FILE}`);
  });
};

describe('the list of intended differences', () => {
  it(`has only what ${RELEASE}, the release in production, does not write yet`, async () => {
    await expect(staleDifferences()).resolves.toStrictEqual([]);
  }, 300000);
});
