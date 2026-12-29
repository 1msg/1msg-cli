import type { Command } from 'commander';

import type { CliContext } from './context';

import { writeCompletionCache } from './completion';
import { resolveChannel } from './config';
import { destStringPhone, requireDest } from './dest';
import { usage } from './errors';
import { ok, printApiResult, printSent, withClient } from './execute';
import { parseInteger, parseJsonFlag, readJsonFile, readJsonValue } from './io';
import { globalsFrom } from './local';
import { asArray, asRecord, pickString, printTable } from './output';

/** List templates, refresh the completion cache, and print a table. */
export async function handleTemplateList(
  ctx: CliContext,
  cmd: Command,
  opts: { limit?: string; offset?: string; sort?: string },
): Promise<number> {
  const flags = globalsFrom(cmd);
  /** Request the template page described by the list flags. */
  const body = await withClient(ctx, flags, (client) =>
    client.templates.listTemplates(
      client.config.token,
      parseInteger(opts.limit, '--limit'),
      parseInteger(opts.offset, '--offset'),
      opts.sort as never,
    ),
  );
  const rec = asRecord(body);
  const templates = asArray(rec.templates);
  const names = templates.map((item) => pickString(asRecord(item), ['name'])).filter(Boolean);
  try {
    const resolved = resolveChannel(ctx, flags);
    writeCompletionCache(ctx, resolved.name || 'env', names);
  } catch {
    // cache is best-effort
  }
  /** Render templates as a table and print the total count. */
  printApiResult(ctx, flags, body, () => {
    /** Project one template record onto the table columns. */
    const rows = templates.map((item) => {
      const row = asRecord(item);
      return {
        name: pickString(row, ['name']),
        status: pickString(row, ['status']),
        language: pickString(row, ['language', 'lang']),
        category: pickString(row, ['category']),
        id: pickString(row, ['id']),
      };
    });
    printTable(ctx.stdout, ctx.stderr, ['name', 'status', 'language', 'category', 'id'], rows);
    const total = rec.total ?? templates.length;
    if (rows.length) ctx.stdout.write(`total ${total}\n`);
  });
  return ok();
}

/** Send one approved template to a phone or chat. */
export async function handleTemplateSend(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    quote?: string;
    name?: string;
    lang?: string;
    namespace?: string;
    params?: string;
    paramsFile?: string;
    mmLite?: boolean;
    activitySharing?: boolean;
    ttl?: string;
  },
): Promise<number> {
  if (!opts.name) usage('--name is required', '1msg template send --help');
  requireDest(opts, '1msg template send --help');
  const dest = destStringPhone(opts);
  let params = parseJsonFlag(opts.params, '--params');
  if (opts.paramsFile) params = await readJsonValue(ctx, opts.paramsFile);
  const payload: Record<string, unknown> = {
    template: opts.name,
    ...dest,
  };
  if (opts.lang) payload.language = { policy: 'deterministic', code: opts.lang };
  if (opts.namespace) payload.namespace = opts.namespace;
  if (params !== undefined) payload.params = params;
  if (opts.mmLite) payload.useMMlite = true;
  if (opts.activitySharing) payload.messageActivitySharing = true;
  const ttl = parseInteger(opts.ttl, '--ttl');
  if (ttl !== undefined) payload.messageSendTtlSeconds = ttl;
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.templates.sendTemplate(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Create a template from a JSON file, with optional flag overrides. */
export async function handleTemplateAdd(
  ctx: CliContext,
  cmd: Command,
  opts: { fromFile?: string; name?: string; category?: string; language?: string },
): Promise<number> {
  if (!opts.fromFile) usage('--from-file is required', '1msg template add --help');
  const payload = await readJsonFile(ctx, opts.fromFile);
  if (!Array.isArray(payload.components))
    usage('components[] is absent', '1msg template add --help');
  if (opts.name) payload.name = opts.name;
  if (opts.category) payload.category = opts.category;
  if (opts.language) payload.language = opts.language;
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.templates.addTemplate(client.config.token, payload as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

/** Delete a template by name. */
export async function handleTemplateRemove(
  ctx: CliContext,
  cmd: Command,
  opts: { name?: string },
): Promise<number> {
  if (!opts.name) usage('--name is required', '1msg template remove --help');
  const flags = globalsFrom(cmd);
  /** Delete the named template through the SDK. */
  const body = await withClient(ctx, flags, (client) =>
    client.templates.removeTemplate(client.config.token, { name: opts.name } as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}
