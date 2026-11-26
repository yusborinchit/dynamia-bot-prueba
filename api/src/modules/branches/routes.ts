import { branchBodySchema, branchSchema, idParamsSchema } from '@wsp/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { deleteBranch, updateBranch } from './service';

export const branchRoutes: FastifyPluginAsyncZod = async (app) => {
  app.put(
    '/:id',
    {
      schema: {
        params: idParamsSchema,
        body: branchBodySchema,
        response: { 200: branchSchema },
      },
    },
    async (request) => updateBranch(request.params.id, request.body),
  );

  app.delete('/:id', { schema: { params: idParamsSchema } }, async (request, reply) => {
    await deleteBranch(request.params.id);
    return reply.status(204).send();
  });
};
