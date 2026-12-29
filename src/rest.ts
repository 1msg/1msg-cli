import type { Command } from 'commander';

import type { CliContext } from './context';

import { parsePhone } from './dest';
import { CliExit, EXIT_API_4XX, usage } from './errors';
import { ok, outputOpts, printApiResult, withClient } from './execute';
import { basenameOf, fileToDataUri, parseInteger, readBinaryFile } from './io';
import { globalsFrom } from './local';
import {
  asArray,
  asRecord,
  meErrorMessage,
  pickString,
  printError,
  printKv,
  printMe,
  printTable,
} from './output';

function settingsApi(client: { channel: unknown }) {
  return client.channel as {
    listSettings: (token: string) => Promise<unknown>;
    createSettings: (token: string, body: unknown) => Promise<unknown>;
  };
}

/** Commander dual `--foo` / `--no-foo` share one boolean; omitted stays undefined. */
function dualBool(value: unknown, negated?: unknown): boolean | undefined {
  if (negated === true) return false;
  if (value === true) return true;
  if (value === false) return false;
  return undefined;
}

export async function handleMe(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) => client.profile.getMe(client.config.token));
  const errorMessage = meErrorMessage(body);
  if (errorMessage && !flags.json) {
    printError(ctx.stderr, outputOpts(flags, ctx), new Error(errorMessage));
    throw new CliExit(EXIT_API_4XX);
  }
  printApiResult(ctx, flags, body, () => printMe(ctx.stdout, body, ctx.stderr));
  return ok();
}

export async function handleMeUpdate(
  ctx: CliContext,
  cmd: Command,
  opts: {
    about?: string;
    address?: string;
    description?: string;
    email?: string;
    vertical?: string;
    photo?: string;
    website?: string[];
  },
): Promise<number> {
  const payload: Record<string, unknown> = {};
  if (opts.about !== undefined) payload.about = opts.about;
  if (opts.address !== undefined) payload.address = opts.address;
  if (opts.description !== undefined) payload.description = opts.description;
  if (opts.email !== undefined) payload.email = opts.email;
  if (opts.vertical !== undefined) payload.vertical = opts.vertical;
  if (opts.photo !== undefined) payload.photo = opts.photo;
  if (opts.website?.length) payload.websites = opts.website;
  if (Object.keys(payload).length === 0) usage('pass at least one flag', '1msg me --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.profile.updateMe(client.config.token, payload as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleChannelSettings(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    settingsApi(client).listSettings(client.config.token),
  );
  printApiResult(ctx, flags, body, () => {
    printKv(ctx.stdout, Object.entries(asRecord(body)));
  });
  return ok();
}

export async function handleChannelSettingsSet(
  ctx: CliContext,
  cmd: Command,
  opts: Record<string, unknown>,
): Promise<number> {
  const payload: Record<string, unknown> = {};
  const urls = opts.webhookUrl as string[] | undefined;
  if (urls && urls.length) {
    if (urls.length > 5) usage('--webhook-url max 5', '1msg channel --help');
    payload.webhookUrl = urls.length === 1 ? urls[0] : urls;
  }
  const guaranteed = dualBool(opts.guaranteedHooks, opts.noGuaranteedHooks);
  if (guaranteed !== undefined) payload.guaranteedHooks = guaranteed;
  const ack = dualBool(opts.ackNotifications, opts.noAckNotifications);
  if (ack !== undefined) payload.ackNotificationsOn = ack;
  const rawHooks = dualBool(opts.rawHooks, opts.noRawHooks);
  if (rawHooks !== undefined) payload.rawHooks = rawHooks;
  const analytics = dualBool(opts.templateAnalytics, opts.noTemplateAnalytics);
  if (analytics !== undefined) payload.template_analytics_enabled = analytics;
  const ctaOptOut = dualBool(opts.ctaTrackingOptOut, opts.noCtaTrackingOptOut);
  if (ctaOptOut !== undefined) payload.cta_url_link_tracking_opted_out = ctaOptOut;
  if (Object.keys(payload).length === 0)
    usage('pass at least one settings flag', '1msg channel --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    settingsApi(client).createSettings(client.config.token, payload),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleMmLite(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.getMmLiteStatus(client.config.token),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleAutomation(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.channel.getConversationalAutomation(client.config.token),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleAutomationSet(
  ctx: CliContext,
  cmd: Command,
  opts: { welcome?: boolean; noWelcome?: boolean; prompt?: string[]; command?: string[] },
): Promise<number> {
  const payload: Record<string, unknown> = {};
  const welcome = dualBool(opts.welcome, opts.noWelcome);
  if (welcome !== undefined) payload.enable_welcome_message = welcome;
  if (opts.prompt?.length) {
    if (opts.prompt.length > 4) usage('--prompt max 4', '1msg channel --help');
    for (const p of opts.prompt) {
      if (p.length > 80) usage('each --prompt must be ≤ 80 chars', '1msg channel --help');
    }
    payload.prompts = opts.prompt;
  }
  if (opts.command?.length) {
    payload.commands = opts.command.map((raw) => {
      const idx = raw.indexOf(':');
      if (idx <= 0) usage('--command must be name:description', '1msg channel --help');
      return { command_name: raw.slice(0, idx), command_description: raw.slice(idx + 1) };
    });
  }
  if (Object.keys(payload).length === 0)
    usage('pass at least one automation flag', '1msg channel --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.channel.setConversationalAutomation(client.config.token, payload as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleWebhookGet(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.webhooks.getWebhook(client.config.token),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleWebhookSet(
  ctx: CliContext,
  cmd: Command,
  opts: { url?: string[] },
): Promise<number> {
  const urls = opts.url ?? [];
  if (!urls.length) usage('--url is required', '1msg webhook --help');
  if (urls.length > 5) usage('--url max 5', '1msg webhook --help');
  const webhookUrl = urls.length === 1 ? urls[0] : urls;
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.webhooks.setWebhook(client.config.token, { webhookUrl } as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleWebhookClear(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    settingsApi(client).createSettings(client.config.token, { webhookUrl: '' }),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleMediaUpload(
  ctx: CliContext,
  cmd: Command,
  opts: { file?: string; url?: string },
): Promise<number> {
  if (Boolean(opts.file) === Boolean(opts.url))
    usage('pass exactly one of --file or --url', '1msg media --help');
  let bodyField: string;
  if (opts.url) {
    bodyField = opts.url;
  } else {
    const buf = readBinaryFile(ctx, opts.file as string);
    bodyField = fileToDataUri(buf, basenameOf(opts.file as string));
  }
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.createUploadMedia(client.config.token, {
      body: bodyField,
      url: opts.url,
    } as never),
  );
  printApiResult(ctx, flags, body, () => {
    const rec = asRecord(body);
    ctx.stdout.write(`${rec.mediaId ?? ''}\n`);
  });
  return ok();
}

/** Require a media id, run one SDK media call, and print the API result. */
async function runMediaId(
  ctx: CliContext,
  cmd: Command,
  opts: { id?: string },
  call: (client: Parameters<Parameters<typeof withClient>[2]>[0], id: string) => Promise<unknown>,
): Promise<number> {
  if (!opts.id) usage('--id is required', '1msg media --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) => call(client, opts.id as string));
  printApiResult(ctx, flags, body);
  return ok();
}

/** Fetch one media object by id and print the API result. */
export async function handleMediaGet(
  ctx: CliContext,
  cmd: Command,
  opts: { id?: string },
): Promise<number> {
  return runMediaId(ctx, cmd, opts, (client, id) =>
    client.messaging.retrieveMedia(client.config.token, id),
  );
}

/** Delete one media object by id and print the API result. */
export async function handleMediaDelete(
  ctx: CliContext,
  cmd: Command,
  opts: { id?: string },
): Promise<number> {
  return runMediaId(ctx, cmd, opts, (client, id) =>
    client.messaging.deleteMedia(client.config.token, id),
  );
}

export async function handleUserBlocked(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.users.listBlockedUsers(client.config.token),
  );
  printApiResult(ctx, flags, body, () => {
    const rec = asRecord(body);
    const users = asArray(rec.blockedUsers ?? rec.users ?? rec.data);
    const rows = users.map((item) => {
      const row = asRecord(item);
      return { phone: pickString(row, ['phone', 'wa_id', 'id']) || String(item) };
    });
    printTable(ctx.stdout, ctx.stderr, ['phone'], rows);
  });
  return ok();
}

export async function handleUserBlock(
  ctx: CliContext,
  cmd: Command,
  opts: { to?: string },
  action: 'block' | 'unblock',
): Promise<number> {
  if (!opts.to) usage('--to is required', '1msg user --help');
  const phone = parsePhone(opts.to);
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    action === 'block'
      ? client.users.blockUser(client.config.token, { phone } as never)
      : client.users.unblockUser(client.config.token, { phone } as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleCatalogGet(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.catalog.getCommerce(client.config.token),
  );
  printApiResult(ctx, flags, body, () => {
    const items = Array.isArray(body) ? body : asArray(asRecord(body).data);
    const rows = items.map((item) => {
      const row = asRecord(item);
      return {
        id: pickString(row, ['id']),
        cart: String(row.is_cart_enabled === true),
        visible: String(row.is_catalog_visible === true),
      };
    });
    printTable(ctx.stdout, ctx.stderr, ['id', 'cart', 'visible'], rows);
  });
  return ok();
}

export async function handleCatalogSet(
  ctx: CliContext,
  cmd: Command,
  opts: { cart?: boolean; noCart?: boolean; visible?: boolean; noVisible?: boolean },
): Promise<number> {
  const cart = dualBool(opts.cart, opts.noCart);
  const visible = dualBool(opts.visible, opts.noVisible);
  if (cart === undefined || visible === undefined) {
    usage('pass --cart/--no-cart and --visible/--no-visible', '1msg catalog --help');
  }
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.catalog.createCommerce(client.config.token, {
      params: { is_cart_enabled: cart, is_catalog_visible: visible },
    } as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

function groupId(raw: string | undefined, help: string): string {
  if (!raw) usage('missing group id', help);
  return raw.replace(/@g\.us$/i, '');
}

export async function handleGroupList(
  ctx: CliContext,
  cmd: Command,
  opts: { limit?: string; before?: string; after?: string },
): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.groups.listGroups(
      client.config.token,
      parseInteger(opts.limit, '--limit'),
      opts.before,
      opts.after,
    ),
  );
  printApiResult(ctx, flags, body, () => {
    const rec = asRecord(body);
    const groups = asArray(rec.groups ?? rec.data ?? rec.items);
    const rows = groups.map((item) => {
      const row = asRecord(item);
      const id = pickString(row, ['id', 'groupId']).replace(/@g\.us$/i, '');
      return { id, subject: pickString(row, ['subject', 'name', 'groupName']) };
    });
    printTable(ctx.stdout, ctx.stderr, ['id', 'subject'], rows);
  });
  return ok();
}

export async function handleGroupCreate(
  ctx: CliContext,
  cmd: Command,
  opts: { name?: string; description?: string },
): Promise<number> {
  if (!opts.name) usage('--name is required', '1msg group --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.groups.createGroups(client.config.token, {
      groupName: opts.name,
      description: opts.description,
    } as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleGroupGet(
  ctx: CliContext,
  cmd: Command,
  id: string | undefined,
  opts: { fields?: string },
): Promise<number> {
  const gid = groupId(id, '1msg group --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.groups.getGroupsGroupId(gid, client.config.token, opts.fields),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleGroupUpdate(
  ctx: CliContext,
  cmd: Command,
  id: string | undefined,
  opts: { subject?: string; description?: string; picture?: string },
): Promise<number> {
  const gid = groupId(id, '1msg group --help');
  const payload: Record<string, unknown> = {};
  if (opts.subject) payload.subject = opts.subject;
  if (opts.description) payload.description = opts.description;
  if (opts.picture) payload.profile_picture_file = opts.picture;
  if (!Object.keys(payload).length)
    usage('pass --subject, --description, or --picture', '1msg group --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.groups.createGroupsGroupId(gid, client.config.token, payload as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleGroupDelete(
  ctx: CliContext,
  cmd: Command,
  id: string | undefined,
): Promise<number> {
  const gid = groupId(id, '1msg group --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.groups.deleteGroupsGroupId(gid, client.config.token),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleGroupInviteLink(
  ctx: CliContext,
  cmd: Command,
  id: string | undefined,
  reset: boolean,
): Promise<number> {
  const gid = groupId(id, '1msg group --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    reset
      ? client.groups.createGroupsGroupIdInvitelink(gid, client.config.token)
      : client.groups.getGroupsGroupIdInvitelink(gid, client.config.token),
  );
  printApiResult(ctx, flags, body);
  return ok();
}
