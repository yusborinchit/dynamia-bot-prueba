import { idParamsSchema } from '@wsp/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { getMessageMedia } from './service';

export const messageRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get('/:id/media', { schema: { params: idParamsSchema } }, async (request, reply) => {
    const media = await getMessageMedia(request.params.id);
    return reply
      .header('content-type', media.mimeType)
      .header('cache-control', 'private, max-age=86400')
      .send(media.data);
  });
};
