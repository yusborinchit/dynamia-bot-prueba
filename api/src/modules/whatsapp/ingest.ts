import type { MessageKind } from '@wsp/contracts';
import {
  downloadMediaMessage,
  getContentType,
  isPnUser,
  normalizeMessageContent,
  proto,
  toNumber,
  type WAMessage,
} from 'baileys';
import { and, eq, isNull } from 'drizzle-orm';
import { db } from '#/db/client';
import { messageMedia, messages } from '#/db/schema';
import { upsertBuyer } from '#/modules/buyers/service';

type Content = proto.IMessage;

export type MediaContext = NonNullable<Parameters<typeof downloadMediaMessage>[3]>;

const MAX_MEDIA_BYTES = 15 * 1024 * 1024;
const PDF_MIME_TYPE = 'application/pdf';

const MEDIA_TYPES = new Set<keyof Content>([
  'imageMessage',
  'audioMessage',
  'videoMessage',
  'stickerMessage',
  'documentMessage',
  'documentWithCaptionMessage',
  'ptvMessage',
]);

function textOf(content: Content | null | undefined): string | null {
  const normalized = normalizeMessageContent(content);
  if (!normalized) {
    return null;
  }
  const text =
    normalized.conversation ??
    normalized.extendedTextMessage?.text ??
    normalized.imageMessage?.caption ??
    normalized.videoMessage?.caption ??
    normalized.documentMessage?.caption ??
    null;
  return text?.trim() || null;
}

function quotedTextOf(content: Content): string | null {
  const contextInfo =
    content.extendedTextMessage?.contextInfo ??
    content.imageMessage?.contextInfo ??
    content.videoMessage?.contextInfo ??
    content.audioMessage?.contextInfo ??
    content.documentMessage?.contextInfo ??
    null;
  return textOf(contextInfo?.quotedMessage);
}

function phoneOf(...jids: (string | null | undefined)[]): string | null {
  const jid = jids.find((candidate) => isPnUser(candidate ?? undefined));
  return jid ? (jid.split('@')[0]?.split(':')[0] ?? null) : null;
}

function sentAtOf(message: WAMessage): Date {
  const seconds = toNumber(message.messageTimestamp);
  return seconds > 0 ? new Date(seconds * 1000) : new Date();
}

type Classified =
  | { kind: 'text' | 'media' }
  | { kind: 'image' | 'pdf'; mimeType: string; sizeBytes: number };

function classify(content: Content, type: keyof Content | undefined): Classified | null {
  if (type === 'conversation' || type === 'extendedTextMessage') {
    return { kind: 'text' };
  }
  if (type === undefined || !MEDIA_TYPES.has(type)) {
    return null;
  }
  const image = content.imageMessage;
  if (type === 'imageMessage' && image) {
    return {
      kind: 'image',
      mimeType: image.mimetype ?? 'image/jpeg',
      sizeBytes: toNumber(image.fileLength),
    };
  }
  const document = content.documentMessage;
  if (type === 'documentMessage' && document?.mimetype === PDF_MIME_TYPE) {
    return { kind: 'pdf', mimeType: PDF_MIME_TYPE, sizeBytes: toNumber(document.fileLength) };
  }
  return { kind: 'media' };
}

async function storeMedia(
  messageId: number,
  message: WAMessage,
  classified: Extract<Classified, { mimeType: string }>,
  mediaContext: MediaContext,
): Promise<MessageKind> {
  if (classified.sizeBytes > MAX_MEDIA_BYTES) {
    return 'media';
  }
  const data = await downloadMediaMessage(message, 'buffer', {}, mediaContext);
  if (data.length > MAX_MEDIA_BYTES) {
    return 'media';
  }
  await db
    .insert(messageMedia)
    .values({ messageId, mimeType: classified.mimeType, sizeBytes: data.length, data })
    .onConflictDoNothing();
  return classified.kind;
}

async function applyProtocolMessage(protocol: proto.Message.IProtocolMessage): Promise<void> {
  const targetId = protocol.key?.id;
  if (!targetId) {
    return;
  }
  const pending = and(eq(messages.waMessageId, targetId), isNull(messages.batchId));
  if (protocol.type === proto.Message.ProtocolMessage.Type.MESSAGE_EDIT) {
    const body = textOf(protocol.editedMessage);
    if (body) {
      await db.update(messages).set({ body }).where(pending);
    }
  }
  if (protocol.type === proto.Message.ProtocolMessage.Type.REVOKE) {
    await db.update(messages).set({ deletedAt: new Date() }).where(pending);
  }
}

export async function ingestMessage(
  message: WAMessage,
  groupJid: string,
  mediaContext: MediaContext,
): Promise<void> {
  const { key } = message;
  if (key.remoteJid !== groupJid || key.fromMe || !key.id || !key.participant) {
    return;
  }
  const content = normalizeMessageContent(message.message);
  if (!content) {
    return;
  }
  if (content.protocolMessage) {
    await applyProtocolMessage(content.protocolMessage);
    return;
  }
  const classified = classify(content, getContentType(content));
  if (!classified) {
    return;
  }

  const buyerId = await upsertBuyer({
    waJid: key.participant,
    phone: phoneOf(key.participant, key.participantAlt),
    waName: message.pushName?.trim() || null,
  });

  const [inserted] = await db
    .insert(messages)
    .values({
      waMessageId: key.id,
      buyerId,
      kind: classified.kind,
      body: textOf(content),
      quotedBody: quotedTextOf(content),
      sentAt: sentAtOf(message),
    })
    .onConflictDoNothing()
    .returning({ id: messages.id });
  if (!inserted || !('mimeType' in classified)) {
    return;
  }

  const kind = await storeMedia(inserted.id, message, classified, mediaContext).catch(
    (): MessageKind => 'media',
  );
  if (kind !== classified.kind) {
    await db.update(messages).set({ kind }).where(eq(messages.id, inserted.id));
  }
}
