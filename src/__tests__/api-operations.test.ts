import { Command } from 'commander';

import type { ApiOperation } from '../api-operations.generated';

import { registerApi } from '../register-api';
import { createRecordingClient, makeCtx } from './helpers';

const operation: ApiOperation = {
  operationId: 'sendContactInfo',
  summary: 'Ask for contact info',
  api: 'messaging',
  fields: ['id', 'body'],
  args: [
    { kind: 'field', name: 'id', required: true },
    { kind: 'token' },
    { kind: 'body', required: false },
  ],
};

/** Run the fallback command with the given JSON arguments. */
async function run(args: Record<string, unknown>) {
  const bundle = createRecordingClient();
  const { ctx } = makeCtx({
    /** Use the recording SDK client. */
    createClient: () => bundle.client,
    files: { '/args.json': JSON.stringify(args) },
  });
  const program = new Command().exitOverride();
  registerApi(program, ctx, [operation]);
  const result = program.parseAsync(
    [
      'api',
      'sendContactInfo',
      '--base-url',
      'https://api.1msg.io',
      '--instance-id',
      'ODI1',
      '--token',
      't',
      '--from-file',
      '/args.json',
    ],
    { from: 'user' },
  );
  return { bundle, result };
}

/** Contract operations without a dedicated command stay callable. */
describe('fallback api commands', () => {
  /** Arguments reach the SDK method in its declared order. */
  it('calls the SDK method with ordered arguments', async () => {
    const { bundle, result } = await run({ id: '1', body: 'hi' });
    await result;
    expect(bundle.calls).toEqual([
      {
        method: 'messaging.sendContactInfo',
        args: ['1', bundle.client.config.token, { body: 'hi' }],
      },
    ]);
  });

  /** A missing required argument fails before the SDK call. */
  it('rejects a missing required argument', async () => {
    const { bundle, result } = await run({});
    await expect(result).rejects.toThrow('missing id');
    expect(bundle.calls).toEqual([]);
  });
});
