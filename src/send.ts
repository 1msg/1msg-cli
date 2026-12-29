import type { Command } from 'commander';

import type { CliContext } from './context';

import { destStringPhone, requireDest } from './dest';
import { usage } from './errors';
import { ok, printApiResult, printSent, withClient } from './execute';
import { basenameOf, fileToDataUri, isHttpUrl, parseInteger, readBinaryFile } from './io';
import { globalsFrom } from './local';
import { asArray, asRecord, pickString, printTable, truncate } from './output';

type SendOpts = {
  to?: string;
  chatId?: string;
  quote?: string;
  text?: string;
  file?: string;
  caption?: string;
  filename?: string;
  mediaId?: string;
  mediaType?: string;
  voice?: boolean;
};

/** Validate one message source and its recipient, perform one SDK send operation, then format the response for the CLI. */
export async function handleSend(ctx: CliContext, cmd: Command, opts: SendOpts): Promise<number> {
  const dest = requireDest(opts, '1msg send --help');
  const bodies = [opts.text !== undefined, Boolean(opts.file), Boolean(opts.mediaId)].filter(
    Boolean,
  );
  if (bodies.length !== 1)
    usage('pass exactly one of --text, --file, or --media-id', '1msg send --help');
  const flags = globalsFrom(cmd);
  const toLabel = opts.chatId || (opts.to ? `${opts.to}@c.us` : undefined);

  if (opts.text !== undefined) {
    if (opts.text.length > 4096) usage('--text max 4096 characters', '1msg send --help');
    /** Send only present optional destination fields so omitted values keep the SDK request contract. */
    const body = await withClient(
      ctx,
      flags,
      /** Send validated text and only the destination options explicitly supplied. */ (client) =>
        client.sendMessage({
          body: opts.text as string,
          ...(dest.quotedMsgId === undefined ? {} : { quotedMsgId: dest.quotedMsgId }),
          ...(dest.chatId === undefined ? {} : { chatId: dest.chatId }),
          ...(dest.phone === undefined ? {} : { phone: dest.phone }),
        }),
    );
    printSent(ctx, flags, body, toLabel);
    return ok();
  }

  let fileBody: string | undefined;
  let filename = opts.filename;
  if (opts.file) {
    if (isHttpUrl(opts.file)) {
      if (!filename) usage('https --file requires --filename', '1msg send --help');
      fileBody = opts.file;
    } else {
      const buf = readBinaryFile(ctx, opts.file);
      filename = filename || basenameOf(opts.file);
      fileBody = fileToDataUri(buf, filename);
    }
  }
  if (opts.mediaId && !opts.mediaType) {
    usage('--media-type is required with --media-id', '1msg send --help');
  }
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendFile(
      client.config.token,
      fileBody,
      filename,
      opts.mediaId,
      opts.mediaType as never,
      opts.voice,
      opts.caption,
      dest.quotedMsgId,
      dest.chatId,
      dest.phone,
    ),
  );
  printSent(ctx, flags, body, toLabel);
  return ok();
}

export async function handleMessageList(
  ctx: CliContext,
  cmd: Command,
  opts: {
    chatId?: string;
    limit?: string;
    last?: boolean;
    msgId?: string;
    minTime?: string;
    maxTime?: string;
    firstNumber?: string;
    lastNumber?: string;
  },
): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.listMessages(
      client.config.token,
      opts.chatId,
      parseInteger(opts.limit, '--limit'),
      opts.last,
      parseInteger(opts.lastNumber, '--last-number'),
      parseInteger(opts.firstNumber, '--first-number'),
      parseInteger(opts.minTime, '--min-time'),
      parseInteger(opts.maxTime, '--max-time'),
      opts.msgId,
    ),
  );
  const rec = asRecord(body);
  const messages = asArray(rec.messages ?? rec.data);
  if (typeof rec.notice === 'string' && messages.length === 0) {
    printApiResult(ctx, flags, body, () => {
      ctx.stdout.write(`${rec.notice}\n`);
    });
    return ok();
  }
  printApiResult(ctx, flags, body, () => {
    const rows = messages.map((item) => {
      const row = asRecord(item);
      return {
        time: pickString(row, ['time', 'timestamp', 't', 'messageNumber']),
        chat_id: pickString(row, ['chatId', 'chat_id', 'chatid']),
        from: pickString(row, ['from', 'author', 'senderName']),
        type: pickString(row, ['type']),
        id: pickString(row, ['id', 'messageId', 'msgId']),
        body: truncate(pickString(row, ['body', 'text', 'caption'])),
      };
    });
    printTable(ctx.stdout, ctx.stderr, ['time', 'chat_id', 'from', 'type', 'id', 'body'], rows);
  });
  return ok();
}

export async function handleMessageRead(
  ctx: CliContext,
  cmd: Command,
  opts: { messageId?: string; typing?: boolean },
): Promise<number> {
  if (!opts.messageId) usage('--message-id is required', '1msg message read --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.createReadMessage(client.config.token, opts.messageId, undefined, opts.typing),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

export async function handleMessageReact(
  ctx: CliContext,
  cmd: Command,
  opts: { to?: string; chatId?: string; messageId?: string; emoji?: string },
): Promise<number> {
  if (opts.messageId === undefined) usage('--message-id is required', '1msg message react --help');
  if (opts.emoji === undefined) usage('--emoji is required', '1msg message react --help');
  requireDest(opts, '1msg message react --help');
  const dest = destStringPhone(opts);
  const flags = globalsFrom(cmd);
  const payload = {
    body: opts.emoji,
    quotedMsgId: opts.messageId,
    ...dest,
  };
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendReaction(client.config.token, payload as never),
  );
  printSent(ctx, flags, body);
  return ok();
}

/** Validate location coordinates and destination before forwarding a typed SDK request and rendering the response. */
export async function handleMessageLocation(
  ctx: CliContext,
  cmd: Command,
  opts: {
    to?: string;
    chatId?: string;
    quote?: string;
    lat?: string;
    lng?: string;
    name?: string;
    address?: string;
  },
): Promise<number> {
  if (opts.lat === undefined || opts.lng === undefined) {
    usage('--lat and --lng are required', '1msg message location --help');
  }
  const lat = Number(opts.lat);
  const lng = Number(opts.lng);
  if (!Number.isFinite(lat) || lat < -90 || lat > 90)
    usage('--lat must be -90..90', '1msg message location --help');
  if (!Number.isFinite(lng) || lng < -180 || lng > 180)
    usage('--lng must be -180..180', '1msg message location --help');
  const dest = requireDest(opts, '1msg message location --help');
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.messaging.sendLocation(
      client.config.token,
      String(opts.lat),
      String(opts.lng),
      opts.address,
      opts.name,
      dest.quotedMsgId,
      dest.chatId,
      dest.phone,
    ),
  );
  printSent(ctx, flags, body);
  return ok();
}
