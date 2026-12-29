import type { Command } from 'commander';

import type { CliContext } from './context';

import { applyCommon, bindCommandAction, destFlags, wrap } from './command-binding';
import { collect } from './io';
import { missingSubcommand } from './local';
import { registerInformationRequests } from './message-information';
import { handleMessageSticker } from './message-sticker';
import {
  handleMessageList,
  handleMessageLocation,
  handleMessageReact,
  handleMessageRead,
  handleSend,
} from './send';
import {
  handleMessageAddress,
  handleMessageButtons,
  handleMessageCarousel,
  handleMessageContact,
  handleMessageCta,
  handleMessageFlow,
  handleMessageMenu,
  handleMessageOrder,
  handleMessagePayment,
  handleMessageProduct,
} from './send-interactive';

/** Register send, list, read, react and location under `message`. */
function registerMessageBasics(message: Command, ctx: CliContext): void {
  const messageSend = applyCommon(message.command('send'), ctx, 'message send');
  destFlags(messageSend);
  messageSend.option('--text <body>');
  messageSend.option('--file <path>');
  messageSend.option('--caption <text>');
  messageSend.option('--filename <name>');
  messageSend.option('--media-id <id>');
  messageSend.option('--media-type <type>');
  messageSend.option('--voice');
  bindCommandAction(messageSend, ctx, handleSend);

  const messageList = applyCommon(message.command('list'), ctx, 'message list');
  messageList.option('--chat-id <id>');
  messageList.option('--limit <n>');
  messageList.option('--last');
  messageList.option('--msg-id <id>');
  messageList.option('--min-time <unix>');
  messageList.option('--max-time <unix>');
  messageList.option('--first-number <n>');
  messageList.option('--last-number <n>');
  bindCommandAction(messageList, ctx, handleMessageList);

  const messageRead = applyCommon(message.command('read'), ctx, 'message read');
  messageRead.option('--message-id <id>');
  messageRead.option('--typing');
  bindCommandAction(messageRead, ctx, handleMessageRead);

  const messageReact = applyCommon(message.command('react'), ctx, 'message react');
  destFlags(messageReact);
  messageReact.option('--message-id <id>');
  messageReact.option('--emoji <emoji>');
  bindCommandAction(messageReact, ctx, handleMessageReact);

  const messageLocation = applyCommon(message.command('location'), ctx, 'message location');
  destFlags(messageLocation);
  messageLocation.option('--lat <n>');
  messageLocation.option('--lng <n>');
  messageLocation.option('--name <text>');
  messageLocation.option('--address <text>');
  bindCommandAction(messageLocation, ctx, handleMessageLocation);

  registerInformationRequests(message, ctx);
}

/** Register contact, buttons, menu and carousel under `message`. */
function registerMessageCards(message: Command, ctx: CliContext): void {
  const messageContact = applyCommon(message.command('contact'), ctx, 'message contact');
  destFlags(messageContact);
  messageContact.option('--name <formatted>');
  messageContact.option('--first-name <text>');
  messageContact.option('--last-name <text>');
  messageContact.option('--phone <number>');
  messageContact.option('--email <email>');
  messageContact.option('--org <company>');
  messageContact.option('--title <text>');
  messageContact.option('--url <url>');
  messageContact.option('--from-file <path>');
  bindCommandAction(messageContact, ctx, handleMessageContact);

  const messageButtons = applyCommon(message.command('buttons'), ctx, 'message buttons');
  destFlags(messageButtons);
  messageButtons.option('--text <body>');
  messageButtons.option('--footer <text>');
  messageButtons.option('--button <id:title>', 'repeatable', collect, [] as string[]);
  messageButtons.option('--from-file <path>');
  bindCommandAction(messageButtons, ctx, handleMessageButtons);

  const messageMenu = applyCommon(message.command('menu'), ctx, 'message menu');
  destFlags(messageMenu);
  messageMenu.option('--from-file <path>');
  messageMenu.option('--text <body>');
  messageMenu.option('--button-text <text>');
  messageMenu.option('--title <text>');
  messageMenu.option('--footer <text>');
  bindCommandAction(messageMenu, ctx, handleMessageMenu);

  const messageCarousel = applyCommon(message.command('carousel'), ctx, 'message carousel');
  destFlags(messageCarousel);
  messageCarousel.option('--text <body>');
  messageCarousel.option('--from-file <path>');
  bindCommandAction(messageCarousel, ctx, handleMessageCarousel);
}

/** Register product, CTA, address, order, payment, sticker and flow under `message`. */
function registerMessageCommerce(message: Command, ctx: CliContext): void {
  const messageProduct = applyCommon(message.command('product'), ctx, 'message product');
  destFlags(messageProduct);
  messageProduct.option('--text <body>');
  messageProduct.option('--header <text>');
  messageProduct.option('--footer <text>');
  messageProduct.option('--catalog-id <id>');
  messageProduct.option('--product-id <retailer-id>');
  messageProduct.option('--from-file <path>');
  bindCommandAction(messageProduct, ctx, handleMessageProduct);

  const messageCta = applyCommon(message.command('cta'), ctx, 'message cta');
  destFlags(messageCta);
  messageCta.option('--text <body>');
  messageCta.option('--button <label>');
  messageCta.option('--url <https>');
  messageCta.option('--footer <text>');
  messageCta.option('--from-file <path>');
  bindCommandAction(messageCta, ctx, handleMessageCta);

  const messageAddress = applyCommon(message.command('address'), ctx, 'message address');
  destFlags(messageAddress);
  messageAddress.option('--text <body>');
  messageAddress.option('--country <IN|SG>');
  messageAddress.option('--from-file <path>');
  bindCommandAction(messageAddress, ctx, handleMessageAddress);

  const messageOrder = applyCommon(message.command('order'), ctx, 'message order');
  destFlags(messageOrder);
  messageOrder.option('--name <template>');
  messageOrder.option('--lang <code>');
  messageOrder.option('--namespace <id>');
  messageOrder.option('--reference-id <id>');
  messageOrder.option('--currency <code>');
  messageOrder.option('--from-file <path>');
  bindCommandAction(messageOrder, ctx, handleMessageOrder);

  const messagePayment = applyCommon(message.command('payment'), ctx, 'message payment');
  messagePayment.option('--to <phone>');
  messagePayment.option('--chat-id <id>');
  messagePayment.option('--region <IN|SG|BR>');
  messagePayment.option('--text <body>');
  messagePayment.option('--from-file <path>');
  bindCommandAction(messagePayment, ctx, handleMessagePayment);

  const messageSticker = applyCommon(message.command('sticker'), ctx, 'message sticker');
  destFlags(messageSticker);
  messageSticker.option('--link <https>');
  messageSticker.option('--media-id <id>');
  messageSticker.option('--file <path>');
  bindCommandAction(messageSticker, ctx, handleMessageSticker);

  const messageFlow = applyCommon(message.command('flow'), ctx, 'message flow');
  destFlags(messageFlow);
  messageFlow.option('--text <body>');
  messageFlow.option('--flow-id <id>');
  messageFlow.option('--flow-token <token>');
  messageFlow.option('--cta <text>');
  messageFlow.option('--header <text>');
  messageFlow.option('--footer <text>');
  messageFlow.option('--action <navigate|data_exchange>');
  messageFlow.option('--screen <id>');
  messageFlow.option('--mode <draft|published>');
  messageFlow.option('--from-file <path>');
  bindCommandAction(messageFlow, ctx, handleMessageFlow);
}

/** Register the message command family without executing handlers. */
export function registerMessageCommands(program: Command, ctx: CliContext): void {
  const message = applyCommon(program.command('message'), ctx, 'message');
  message.action(wrap(() => missingSubcommand(ctx, 'message')));
  registerMessageBasics(message, ctx);
  registerMessageCards(message, ctx);
  registerMessageCommerce(message, ctx);
}
