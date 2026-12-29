import type { Client } from '@1msg/sdk';
import type { Command } from 'commander';

import type { ApiOperation } from './api-operations.generated';
import type { CliContext } from './context';

import { API_OPERATIONS } from './api-operations.generated';
import { applyCommon, wrap } from './command-binding';
import { OPERATION_COMMANDS, SKIPPED_OPERATION_IDS } from './commands';
import { UsageError } from './errors';
import { printApiResult, withClient } from './execute';
import { globalsFrom, missingSubcommand } from './local';

type SdkMethod = (...args: unknown[]) => Promise<unknown>;

/** Read the JSON argument object. `-` reads stdin. */
async function readArgs(
  ctx: CliContext,
  file: string | undefined,
): Promise<Record<string, unknown>> {
  if (!file) return {};
  const raw = file === '-' ? await ctx.readStdin() : ctx.fs.readFileSync(file, 'utf8');
  let parsed: unknown;
  try {
    parsed = JSON.parse(String(raw));
  } catch {
    throw new UsageError(`invalid JSON in ${file}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new UsageError(`${file} must contain a JSON object`);
  }
  return parsed as Record<string, unknown>;
}

/** Arrange the JSON arguments in the order the SDK method expects. */
function sdkArguments(
  operation: ApiOperation,
  token: string,
  args: Record<string, unknown>,
): unknown[] {
  const named = new Set(operation.args.flatMap((arg) => (arg.name ? [arg.name] : [])));
  const body = Object.fromEntries(Object.entries(args).filter(([key]) => !named.has(key)));
  return operation.args.map(
    /** Pick the token, the remaining body fields, or one named field. */ (arg) => {
      if (arg.kind === 'token') return token;
      if (arg.kind === 'body') {
        return Object.keys(body).length || arg.required ? body : undefined;
      }
      const value = args[arg.name ?? ''];
      if (value === undefined && arg.required) {
        throw new UsageError(`missing ${arg.name} in --from-file`);
      }
      return value;
    },
  );
}

/** Call the generated SDK method for one operation. */
function invoke(
  client: Client,
  operation: ApiOperation,
  args: Record<string, unknown>,
): Promise<unknown> {
  const api = (client as unknown as Record<string, Record<string, SdkMethod>>)[operation.api];
  const method = api?.[operation.operationId];
  if (!method) {
    throw new UsageError(`SDK has no method ${operation.operationId}`);
  }
  return method.apply(api, sdkArguments(operation, client.config.token, args));
}

/** Register `1msg api` for contract operations without a dedicated command. */
export function registerApi(
  program: Command,
  ctx: CliContext,
  operations: readonly ApiOperation[] = API_OPERATIONS,
): void {
  if (!operations.length) return;
  if (operations === API_OPERATIONS) {
    /** The published fallback catalog must not repeat a hand-written or skipped operation. */
    for (const operation of operations) {
      if (
        OPERATION_COMMANDS[operation.operationId] ||
        (SKIPPED_OPERATION_IDS as readonly string[]).includes(operation.operationId)
      ) {
        throw new Error(`fallback catalog includes ${operation.operationId}`);
      }
    }
  }
  const root = applyCommon(program.command('api'), ctx, 'api');
  root.action(wrap(() => missingSubcommand(ctx, 'api')));
  for (const operation of operations) {
    const command = applyCommon(
      root.command(operation.operationId),
      ctx,
      `api ${operation.operationId}`,
    );
    command.option('--from-file <path>');
    command.action(
      wrap(
        /** Read the JSON arguments, call the SDK and print the result. */ async (opts: {
          fromFile?: string;
        }) => {
          const flags = globalsFrom(command);
          const args = await readArgs(ctx, opts.fromFile);
          const result = await withClient(ctx, flags, (client) => invoke(client, operation, args));
          printApiResult(ctx, flags, result);
        },
      ),
    );
  }
}
