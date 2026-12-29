import type { Command } from 'commander';

import type { CliContext } from './context';

import { usage } from './errors';
import { ok, printApiResult, withClient } from './execute';
import { readFromFile } from './io';
import { globalsFrom } from './local';
import { asArray, asRecord, pickString, printTable } from './output';

/** Return the optional WABA account id used to scope flow operations. */
function waba(opts: { wabaAccountId?: string }): string | undefined {
  return opts.wabaAccountId;
}

/** List flows for the selected channel and print a short table. */
export async function handleFlowList(
  ctx: CliContext,
  cmd: Command,
  opts: { wabaAccountId?: string; fields?: string },
): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.flows.listFlows(client.config.token, waba(opts), opts.fields),
  );
  /** Render the flow list as a compact table. */
  printApiResult(ctx, flags, body, () => {
    const rec = asRecord(body);
    const items = asArray(rec.items ?? rec.data ?? rec.flows);
    /** Project one flow record onto the table columns. */
    const rows = items.map((item) => {
      const row = asRecord(item);
      const categories = row.categories;
      return {
        id: pickString(row, ['id']),
        name: pickString(row, ['name']),
        status: pickString(row, ['status']),
        categories: Array.isArray(categories) ? categories.join(',') : String(categories ?? ''),
      };
    });
    printTable(ctx.stdout, ctx.stderr, ['id', 'name', 'status', 'categories'], rows);
  });
  return ok();
}

/** Create a flow from flags and an optional JSON document. */
export async function handleFlowCreate(
  ctx: CliContext,
  cmd: Command,
  opts: {
    name?: string;
    category?: string[];
    endpoint?: string;
    publish?: boolean;
    jsonFile?: string;
    wabaAccountId?: string;
  },
): Promise<number> {
  if (!opts.name) usage('--name is required', '1msg flow --help');
  const categories = opts.category ?? [];
  const payload: Record<string, unknown> = { name: opts.name, categories };
  if (opts.endpoint) payload.endpointUri = opts.endpoint;
  if (opts.publish) payload.publish = true;
  if (opts.jsonFile) {
    const raw = await readFromFile(ctx, opts.jsonFile);
    payload.flowJson = JSON.parse(raw || '{}');
  }
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.flows.createFlows(client.config.token, payload as never, waba(opts)),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

/** Run one flow lifecycle operation against a required flow id. */
export async function handleFlowIdOp(
  ctx: CliContext,
  cmd: Command,
  id: string | undefined,
  kind: 'get' | 'delete' | 'preview' | 'publish' | 'deprecate',
  opts: { wabaAccountId?: string },
): Promise<number> {
  if (!id) usage('missing flow id', '1msg flow --help');
  const flags = globalsFrom(cmd);
  /** Dispatch the selected flow lifecycle call with the shared account scope. */
  const body = await withClient(ctx, flags, (client) => {
    const token = client.config.token;
    const w = waba(opts);
    switch (kind) {
      case 'get':
        return client.flows.getFlowsFlowId(id, token, w);
      case 'delete':
        return client.flows.deleteFlowsFlowId(id, token, w);
      case 'preview':
        return client.flows.getFlowsFlowIdPreview(id, token, w);
      case 'publish':
        return client.flows.createFlowsFlowIdPublish(id, token, w);
      case 'deprecate':
        return client.flows.createFlowsFlowIdDeprecate(id, token, w);
      default:
        usage('unknown flow command', '1msg flow --help');
    }
  });
  printApiResult(ctx, flags, body);
  return ok();
}

/** Update flow name, categories or endpoint metadata. */
export async function handleFlowMetadata(
  ctx: CliContext,
  cmd: Command,
  id: string | undefined,
  opts: { name?: string; category?: string[]; endpoint?: string; wabaAccountId?: string },
): Promise<number> {
  if (!id) usage('missing flow id', '1msg flow --help');
  const payload: Record<string, unknown> = {};
  if (opts.name) payload.name = opts.name;
  if (opts.category?.length) payload.categories = opts.category;
  if (opts.endpoint) payload.endpointUri = opts.endpoint;
  const flags = globalsFrom(cmd);
  /** Send only the metadata fields the caller provided. */
  const body = await withClient(ctx, flags, (client) =>
    client.flows.patchFlowsFlowIdMetadata(id, client.config.token, payload as never, waba(opts)),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

/** Read the requested JSON document from injected file IO, upload it through the SDK, and preserve API error handling. */
export async function handleFlowAssets(
  ctx: CliContext,
  cmd: Command,
  id: string | undefined,
  opts: { jsonFile?: string; wabaAccountId?: string },
): Promise<number> {
  if (!id) usage('missing flow id', '1msg flow --help');
  if (!opts.jsonFile) usage('--json-file is required', '1msg flow --help');
  const raw = await readFromFile(ctx, opts.jsonFile);
  const flowJson: unknown = JSON.parse(raw || '{}');
  const flags = globalsFrom(cmd);
  /** Upload the parsed flow JSON as the flow asset payload. */
  const body = await withClient(ctx, flags, (client) =>
    client.flows.patchFlowsFlowIdAssets(id, client.config.token, { flowJson } as never, waba(opts)),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

/** Print the current WhatsApp business encryption key status. */
export async function handleFlowEncryption(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.flows.getWhatsappBusinessEncryption(client.config.token),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

/** Upload a business public key from a PEM file. */
export async function handleFlowEncryptionSet(
  ctx: CliContext,
  cmd: Command,
  opts: { pemFile?: string },
): Promise<number> {
  if (!opts.pemFile) usage('--pem-file is required', '1msg flow --help');
  const pem = (await readFromFile(ctx, opts.pemFile)) ?? '';
  const flags = globalsFrom(cmd);
  /** Upload the PEM public key through the flows encryption endpoint. */
  const body = await withClient(ctx, flags, (client) =>
    client.flows.setWhatsappBusinessEncryption(client.config.token, {
      business_public_key: pem,
    } as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}
