import { helpFor, helpKeys } from '../help-text';
import { runCli } from '../run';
import { makeCtx } from './helpers';

/** Turn a frozen help key into the CLI argv that prints that page. */
function argvForHelpKey(key: string): string[] {
  if (key === 'root') return ['--help'];
  return [...key.split(' '), '--help'];
}

/** Compare live --help output with the frozen help pages. */
describe('RFC --help snapshots', () => {
  /** Every frozen help key must print the same page the contract stores. */
  it('prints frozen help for every RFC page', async () => {
    const keys = helpKeys();
    expect(keys.length).toBeGreaterThan(20);
    for (const key of keys) {
      const { ctx, stdout } = makeCtx();
      const code = await runCli(argvForHelpKey(key), ctx);
      expect({ key, code }).toEqual({ key, code: 0 });
      expect({ key, out: stdout.toString() }).toEqual({ key, out: helpFor(key) });
    }
  });

  /** Root help must stay the frozen overview page. */
  it('root --help matches RFC root page', async () => {
    const { ctx, stdout } = makeCtx();
    const code = await runCli(['--help'], ctx);
    expect(code).toBe(0);
    expect(stdout.toString()).toBe(helpFor('root'));
    expect(stdout.toString()).toContain('1msg — command-line client');
    expect(stdout.toString()).not.toContain('not implemented yet');
  });
});
