import type { Command } from 'commander';

import type { CliContext } from './context';

import { parsePhone } from './dest';
import { usage } from './errors';
import { ok, printApiResult, withClient } from './execute';
import { readFromFile, readJsonFile } from './io';
import { globalsFrom } from './local';

/** Print the current WhatsApp calling settings. */
export async function handleCallSettings(ctx: CliContext, cmd: Command): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.calling.getCallingSettings(client.config.token),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

/** Replace calling settings from a JSON file. */
export async function handleCallSettingsSet(
  ctx: CliContext,
  cmd: Command,
  opts: { fromFile?: string },
): Promise<number> {
  if (!opts.fromFile) usage('--from-file is required', '1msg call --help');
  const payload = await readJsonFile(ctx, opts.fromFile);
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.calling.updateCallingSettings(client.config.token, payload as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}

/** Read the SDP document required by connect, pre-accept and accept. */
async function readSdp(
  ctx: CliContext,
  filePath: string | undefined,
  help: string,
): Promise<string> {
  if (!filePath) usage('--sdp-file is required', help);
  return (await readFromFile(ctx, filePath)) ?? '';
}

/** Start an outbound WhatsApp call with the SDP offer from a file. */
export async function handleCallConnect(
  ctx: CliContext,
  cmd: Command,
  opts: { to?: string; sdpFile?: string; callbackData?: string },
): Promise<number> {
  if (!opts.to) usage('--to is required', '1msg call --help');
  const sdp = await readSdp(ctx, opts.sdpFile, '1msg call --help');
  const payload: Record<string, unknown> = {
    messaging_product: 'whatsapp',
    action: 'connect',
    to: String(parsePhone(opts.to)),
    session: { sdp_type: 'offer', sdp },
  };
  if (opts.callbackData) payload.biz_opaque_callback_data = opts.callbackData;
  return sendCall(ctx, cmd, payload);
}

/** Accept, reject or hang up an existing WhatsApp call. */
export async function handleCallControl(
  ctx: CliContext,
  cmd: Command,
  action: 'pre_accept' | 'accept' | 'reject' | 'terminate',
  opts: { callId?: string; sdpFile?: string },
): Promise<number> {
  if (!opts.callId) usage('--call-id is required', '1msg call --help');
  const payload: Record<string, unknown> = {
    messaging_product: 'whatsapp',
    action,
    call_id: opts.callId,
  };
  if (action === 'pre_accept' || action === 'accept') {
    const sdp = await readSdp(ctx, opts.sdpFile, '1msg call --help');
    payload.session = { sdp_type: 'answer', sdp };
  }
  return sendCall(ctx, cmd, payload);
}

/** Send one calling payload and print the API result. */
async function sendCall(
  ctx: CliContext,
  cmd: Command,
  payload: Record<string, unknown>,
): Promise<number> {
  const flags = globalsFrom(cmd);
  const body = await withClient(ctx, flags, (client) =>
    client.calling.initiateCall(client.config.token, payload as never),
  );
  printApiResult(ctx, flags, body);
  return ok();
}
