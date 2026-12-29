import type { Command } from 'commander';

import type { CliContext } from './context';

import { destFields, destStringPhone, parsePhone, requireDest } from './dest';
import { usage } from './errors';
import { ok, printSent, withClient } from './execute';
import { readJsonFile } from './io';
import { globalsFrom } from './local';
import { asArray } from './output';

/** Build one WhatsApp contact card from the command flags. */
function contactCard(opts: {
  name?: string;
  firstName?: string;
  lastName?: string;
  phone?: string;
  email?: string;
  org?: string;
  title?: string;
  url?: string;
}): Record<string, unknown> {
  return {
    name: {
      formatted_name: opts.name,
      first_name: opts.firstName || opts.name?.split(/\s+/)[0],
      last_name: opts.lastName,
    },
    phones: opts.phone ? [{ phone: opts.phone, type: 'CELL' }] : undefined,
    emails: opts.email ? [{ email: opts.email }] : undefined,
    org: opts.org || opts.title ? { company: opts.org, title: opts.title } : undefined,
    urls: opts.url ? [{ url: opts.url }] : undefined,
  };
}

/** Send a contact card from flags or a JSON file. */
export async function handleMessageContact(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    quote?: string;
    name?: string;
    firstName?: string;
    lastName?: string;
    phone?: string;
    email?: string;
    org?: string;
    title?: string;
    url?: string;
    fromFile?: string;
  },
): Promise<number> {
  const flags = globalsFrom(cmd);
  const file = await readJsonFile(ctx, opts.fromFile);
  const dest = destFields(opts);
  if (!opts.fromFile) {
    requireDest(opts, '1msg message contact --help');
    if (!opts.name || !opts.phone)
      usage('--name and --phone are required', '1msg message contact --help');
  }
  const payload: Record<string, unknown> = { ...file };
  if (!payload.contacts && !payload.contact) {
    payload.contacts = [contactCard(opts)];
  }
  if (dest.phone && payload.phone === undefined) payload.phone = dest.phone;
  if (dest.chatId && payload.chatId === undefined) payload.chatId = dest.chatId;
  if (dest.quotedMsgId && payload.quotedMsgId === undefined) payload.quotedMsgId = dest.quotedMsgId;
  if (!payload.phone && !payload.chatId) requireDest(opts, '1msg message contact --help');
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendContact(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Send reply buttons from flags or a JSON file. */
export async function handleMessageButtons(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    quote?: string;
    text?: string;
    footer?: string;
    button?: string[];
    fromFile?: string;
  },
): Promise<number> {
  const flags = globalsFrom(cmd);
  const file = await readJsonFile(ctx, opts.fromFile);
  if (!opts.fromFile) requireDest(opts, '1msg message buttons --help');
  const dest = destStringPhone(opts);
  const buttons = opts.button ?? [];
  if (!opts.fromFile && (!opts.text || buttons.length === 0)) {
    usage('--text and at least one --button are required', '1msg message buttons --help');
  }
  if (buttons.length > 3) usage('--button max 3', '1msg message buttons --help');
  const payload: Record<string, unknown> = { ...file, ...dest };
  if (opts.text) payload.body = opts.text;
  if (opts.footer) payload.footer = opts.footer;
  if (buttons.length) {
    /** Parse one id:title button flag into the API button object. */
    const parsed = buttons.map((raw) => {
      const idx = raw.indexOf(':');
      if (idx <= 0) usage('--button must be id:title', '1msg message buttons --help');
      return { id: raw.slice(0, idx), title: raw.slice(idx + 1) };
    });
    payload.buttons = parsed;
    payload.sections = parsed.map((b) => ({ type: 'reply', reply: b }));
  }
  if (!payload.phone && !payload.chatId) requireDest(opts, '1msg message buttons --help');
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendButton(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Send an interactive list message from a JSON file. */
export async function handleMessageMenu(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    quote?: string;
    fromFile?: string;
    text?: string;
    buttonText?: string;
    title?: string;
    footer?: string;
  },
): Promise<number> {
  if (!opts.fromFile) usage('--from-file is required', '1msg message menu --help');
  const file = await readJsonFile(ctx, opts.fromFile);
  const dest = destStringPhone(opts);
  const payload: Record<string, unknown> = { ...file, ...mergeDefined(dest) };
  if (opts.text) payload.body = opts.text;
  if (opts.buttonText) payload.buttonText = opts.buttonText;
  if (opts.title) payload.title = opts.title;
  if (opts.footer) payload.footer = opts.footer;
  if (!payload.phone && !payload.chatId) requireDest(opts, '1msg message menu --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendList(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Send a carousel from cards or params in a JSON file. */
export async function handleMessageCarousel(
  ctx: CliContext,
  cmd: Command,
  opts: { to?: string; chatId?: string; quote?: string; text?: string; fromFile?: string },
): Promise<number> {
  if (!opts.fromFile) usage('--from-file is required', '1msg message carousel --help');
  const file = await readJsonFile(ctx, opts.fromFile);
  const dest = requireDest(opts, '1msg message carousel --help');
  const cards = asArray(file.cards) as object[];
  const params = asArray(file.params) as object[];
  if (!cards.length && !params.length) {
    usage('JSON must include cards[] and/or params[]', '1msg message carousel --help');
  }
  const flags = globalsFrom(cmd);
  /** Call the published carousel method with the SDK argument order. */
  const body = await withClient(ctx, flags, (client) => {
    const sendCarousel = client.messaging.sendCarousel as unknown as (
      ...args: unknown[]
    ) => Promise<unknown>;
    return sendCarousel(
      client.config.token,
      opts.text ?? (file.body as string | undefined),
      cards.length ? cards : undefined,
      params.length ? params : undefined,
      dest.quotedMsgId,
      dest.chatId,
      dest.phone,
    );
  });
  printSent(ctx, flags, body);
  return ok();
}

/** Send one product or a product payload from a JSON file. */
export async function handleMessageProduct(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    quote?: string;
    text?: string;
    header?: string;
    footer?: string;
    catalogId?: string;
    productId?: string;
    fromFile?: string;
  },
): Promise<number> {
  const hasPair = Boolean(opts.catalogId && opts.productId);
  if (Boolean(opts.fromFile) === hasPair || (!opts.fromFile && !hasPair)) {
    usage(
      'exactly one of: --from-file, or --catalog-id plus --product-id',
      '1msg message product --help',
    );
  }
  const payload = await productOrCtaPayload(ctx, opts, '1msg message product --help');
  if (opts.text) payload.body = opts.text;
  if (opts.header) payload.header = opts.header;
  if (opts.footer) payload.footer = opts.footer;
  if (hasPair) {
    payload.action = {
      catalog_id: opts.catalogId,
      product_retailer_id: opts.productId,
    };
  }
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendProduct(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Send a CTA URL message from flags or a JSON file. */
export async function handleMessageCta(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    quote?: string;
    text?: string;
    button?: string;
    url?: string;
    footer?: string;
    fromFile?: string;
  },
): Promise<number> {
  const payload = await productOrCtaPayload(ctx, opts, '1msg message cta --help');
  if (opts.text) payload.body = opts.text;
  if (opts.button) payload.displayText = opts.button;
  if (opts.url) payload.url = opts.url;
  if (opts.footer) payload.footer = opts.footer;
  if (!payload.body || !payload.displayText || !payload.url) {
    usage('--text, --button, and --url are required', '1msg message cta --help');
  }
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendCtaUrl(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Build the optional structured address from command flags, then send it through the configured SDK client. */
export async function handleMessageAddress(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    quote?: string;
    text?: string;
    country?: string;
    fromFile?: string;
  },
): Promise<number> {
  if (!opts.text) usage('--text is required', '1msg message address --help');
  const dest = requireDest(opts, '1msg message address --help');
  const file = await readJsonFile(ctx, opts.fromFile);
  const payload: Record<string, unknown> = {
    ...file,
    body: opts.text,
    country: opts.country || 'IN',
    ...dest,
  };
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendAddressMessage(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Send order details from a JSON file. */
export async function handleMessageOrder(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    name?: string;
    lang?: string;
    namespace?: string;
    referenceId?: string;
    currency?: string;
    fromFile?: string;
  },
): Promise<number> {
  if (!opts.fromFile) usage('--from-file is required', '1msg message order --help');
  const dest = destFields(opts);
  if (!opts.to && !opts.chatId) requireDest(opts, '1msg message order --help');
  const file = await readJsonFile(ctx, opts.fromFile);
  const payload: Record<string, unknown> = { ...file, ...dest };
  if (opts.name) payload.template = opts.name;
  if (opts.namespace) payload.namespace = opts.namespace;
  if (opts.referenceId) payload.referenceId = opts.referenceId;
  if (opts.currency) payload.currency = opts.currency;
  if (opts.lang) {
    payload.language = { policy: 'deterministic', code: opts.lang };
  }
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendOrderDetails(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Send a payment request to one phone number. */
export async function handleMessagePayment(
  ctx: CliContext,
  cmd: Command,
  opts: { to?: string; region?: string; text?: string; fromFile?: string; chatId?: string },
): Promise<number> {
  if (opts.chatId)
    usage('this command accepts --to only (no --chat-id)', '1msg message payment --help');
  if (!opts.to) usage('missing destination: pass --to', '1msg message payment --help');
  if (!opts.region) usage('--region is required (IN|SG|BR)', '1msg message payment --help');
  const file = await readJsonFile(ctx, opts.fromFile);
  const payload: Record<string, unknown> = {
    ...file,
    phone: parsePhone(opts.to),
    region: opts.region,
  };
  if (opts.text) payload.body = opts.text;
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendPaymentRequest(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Send a Flow message from flags and an optional JSON file. */
export async function handleMessageFlow(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    quote?: string;
    text?: string;
    flowId?: string;
    flowToken?: string;
    cta?: string;
    header?: string;
    footer?: string;
    action?: string;
    screen?: string;
    mode?: string;
    fromFile?: string;
  },
): Promise<number> {
  if (!opts.text || !opts.flowId || !opts.flowToken || !opts.cta) {
    usage('--text, --flow-id, --flow-token, and --cta are required', '1msg message flow --help');
  }
  const dest = requireDest(opts, '1msg message flow --help');
  const file = await readJsonFile(ctx, opts.fromFile);
  const payload = file.flowActionPayload as object | undefined;
  const flags = globalsFrom(cmd);
  /** Forward flow flags and optional JSON fields through the SDK sendFlow call. */
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendFlow(
      client.config.token,
      opts.text as string,
      opts.flowId as string,
      opts.flowToken as string,
      opts.cta as string,
      (opts.header ?? file.header) as never,
      opts.footer ?? (file.footer as string | undefined),
      (opts.action ?? file.flowAction) as never,
      payload,
      file.flowMessageVersion as string | undefined,
      (opts.mode ?? file.mode) as never,
      file.flowActionData as object | undefined,
      opts.screen ?? (file.flowActionScreen as string | undefined),
      dest.quotedMsgId,
      dest.chatId,
      dest.phone,
    ),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Load the optional JSON file and destination shared by product and CTA sends. */
async function productOrCtaPayload(
  ctx: CliContext,
  opts: { to?: string; chatId?: string; quote?: string; fromFile?: string },
  help: string,
): Promise<Record<string, unknown>> {
  requireDest(opts, help);
  const dest = destStringPhone(opts);
  const file = await readJsonFile(ctx, opts.fromFile);
  return { ...file, ...dest };
}

/** Copy only the destination fields that are present. */
function mergeDefined(obj: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(obj)) {
    if (value !== undefined) out[key] = value;
  }
  return out;
}
