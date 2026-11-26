import {
  idParamsSchema,
  orderBranchBodySchema,
  orderDetailSchema,
  orderItemsBodySchema,
  orderListQuerySchema,
  orderListResponseSchema,
  orderMoveItemsBodySchema,
  orderMoveItemsResponseSchema,
} from '@wsp/contracts';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { currentUser } from '#/plugins/auth';
import {
  approveOrder,
  getOrder,
  listOrders,
  moveOrderItems,
  retryOrder,
  setOrderBranch,
  updateOrderItems,
} from './service';

export const orderRoutes: FastifyPluginAsyncZod = async (app) => {
  app.get(
    '/',
    { schema: { querystring: orderListQuerySchema, response: { 200: orderListResponseSchema } } },
    async (request) => ({ data: await listOrders(request.query) }),
  );

  app.get(
    '/:id',
    { schema: { params: idParamsSchema, response: { 200: orderDetailSchema } } },
    async (request) => getOrder(request.params.id),
  );

  app.put(
    '/:id/items',
    {
      schema: {
        params: idParamsSchema,
        body: orderItemsBodySchema,
        response: { 200: orderDetailSchema },
      },
    },
    async (request) => updateOrderItems(request.params.id, request.body),
  );

  app.put(
    '/:id/branch',
    {
      schema: {
        params: idParamsSchema,
        body: orderBranchBodySchema,
        response: { 200: orderDetailSchema },
      },
    },
    async (request) => setOrderBranch(request.params.id, request.body),
  );

  app.post(
    '/:id/move-items',
    {
      schema: {
        params: idParamsSchema,
        body: orderMoveItemsBodySchema,
        response: { 200: orderMoveItemsResponseSchema },
      },
    },
    async (request) => moveOrderItems(request.params.id, request.body),
  );

  app.post(
    '/:id/approve',
    { schema: { params: idParamsSchema, response: { 200: orderDetailSchema } } },
    async (request) => approveOrder(request.params.id, currentUser(request)),
  );

  app.post(
    '/:id/retry',
    { schema: { params: idParamsSchema, response: { 200: orderDetailSchema } } },
    async (request) => retryOrder(request.params.id, request.log),
  );
};
