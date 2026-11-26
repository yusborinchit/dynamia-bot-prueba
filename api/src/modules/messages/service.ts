import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '#/db/client';
import { messageMedia, messages } from '#/db/schema';
import { notFound } from '#/lib/http-error';

export async function listSourceMessages(batchId: number, buyerId: number) {
  const rows = await db
    .select({ message: messages, mediaId: messageMedia.id })
    .from(messages)
    .leftJoin(messageMedia, eq(messageMedia.messageId, messages.id))
    .where(
      and(eq(messages.batchId, batchId), eq(messages.buyerId, buyerId), isNull(messages.deletedAt)),
    )
    .orderBy(asc(messages.sentAt), asc(messages.id));
  return rows.map((row) => ({ ...row.message, hasMedia: row.mediaId !== null }));
}

export async function loadMediaData(messageIds: number[]) {
  if (messageIds.length === 0) {
    return new Map<number, { mimeType: string; data: Buffer }>();
  }
  const rows = await db
    .select({
      messageId: messageMedia.messageId,
      mimeType: messageMedia.mimeType,
      data: messageMedia.data,
    })
    .from(messageMedia)
    .where(inArray(messageMedia.messageId, messageIds));
  return new Map(rows.map((row) => [row.messageId, row]));
}

export async function getMessageMedia(messageId: number) {
  const [media] = await db
    .select({ mimeType: messageMedia.mimeType, data: messageMedia.data })
    .from(messageMedia)
    .where(eq(messageMedia.messageId, messageId));
  if (!media) {
    throw notFound('El mensaje no tiene un archivo guardado.');
  }
  return media;
}
