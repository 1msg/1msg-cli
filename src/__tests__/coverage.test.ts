import { API_OPERATIONS } from '../api-operations.generated';
import { readContractInput } from './contract-inputs';
import { OPERATION_COMMANDS, SKIPPED_OPERATION_IDS } from './operation-map';

/** Collect unique declared operations so the CLI coverage test detects missing command bindings. */
function operationIdsFromSpec(yaml: string): string[] {
  const ids = new Set<string>();
  for (const match of yaml.matchAll(/^\s+operationId:\s+(\S+)\s*$/gm)) {
    if (match[1] !== undefined) ids.add(match[1]);
  }
  return [...ids].sort();
}

/** Compare the distribution command registry with the pinned public producer contract. */
describe('public operationId coverage', () => {
  /** Every public operation is either mapped or explicitly documented as the one legacy exclusion. */
  it('covers every public operation and skips deleteMediaLegacy', () => {
    const specIds = operationIdsFromSpec(readContractInput('openapi.yaml'));
    const mapped = Object.keys(OPERATION_COMMANDS).sort();
    const skipped = [...SKIPPED_OPERATION_IDS];

    const fallback = API_OPERATIONS.map((operation) => operation.operationId);
    expect(specIds.length).toBeGreaterThan(0);
    expect(fallback.filter((id) => mapped.includes(id))).toEqual([]);
    expect(skipped).toEqual(['deleteMediaLegacy']);
    expect(new Set([...mapped, ...skipped, ...fallback])).toEqual(new Set(specIds));
    expect(mapped).not.toContain('deleteMediaLegacy');
  });
});
