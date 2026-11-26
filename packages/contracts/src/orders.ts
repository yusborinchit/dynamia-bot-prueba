import { z } from 'zod';
import { branchRefSchema } from './branches';
import { timestampSchema } from './common';
import { unitSchema } from './products';

export const orderStatusSchema = z.enum(['processing', 'draft', 'failed', 'approved']);

export const MESSAGE_KINDS = ['text', 'image', 'pdf', 'media'] as const;

export const messageKindSchema = z.enum(MESSAGE_KINDS);

export const confidenceSchema = z.enum(['high', 'medium', 'low']);

export const orderItemSchema = z.object({
  id: z.number().int(),
  product_id: z.number().int().nullable(),
  product_name: z.string().nullable(),
  source_message_id: z.number().int().nullable(),
  raw_text: z.string(),
  quantity: z.number(),
  unit: unitSchema,
  confidence: confidenceSchema.nullable(),
});

export const orderMessageSchema = z.object({
  id: z.number().int(),
  kind: messageKindSchema,
  has_media: z.boolean(),
  body: z.string().nullable(),
  quoted_body: z.string().nullable(),
  sent_at: timestampSchema,
});

export const orderSummarySchema = z.object({
  id: z.number().int(),
  batch_id: z.number().int(),
  buyer: z.object({ id: z.number().int(), name: z.string() }),
  branch: branchRefSchema.nullable(),
  branch_label: z.string().nullable(),
  notes: z.string().nullable(),
  status: orderStatusSchema,
  has_unprocessed_media: z.boolean(),
  item_count: z.number().int(),
  unknown_count: z.number().int(),
  error: z.string().nullable(),
  items: z.array(orderItemSchema),
  created_at: timestampSchema,
  approved_at: timestampSchema.nullable(),
});

export const orderDetailSchema = orderSummarySchema.extend({
  messages: z.array(orderMessageSchema),
});

export const orderListQuerySchema = z.object({
  status: orderStatusSchema.optional(),
});

export const orderListResponseSchema = z.object({
  data: z.array(orderSummarySchema),
});

export const orderItemsBodySchema = z.object({
  items: z.array(
    z.object({
      product_id: z.number().int().positive().nullable(),
      source_message_id: z.number().int().positive().nullable(),
      raw_text: z.string().trim().min(1).max(200),
      quantity: z.number().positive(),
      unit: unitSchema,
    }),
  ),
});

export const orderBranchBodySchema = z.object({
  branch_id: z.number().int().positive().nullable(),
});

export const orderMoveItemsBodySchema = z.object({
  item_ids: z.array(z.number().int().positive()).min(1),
  branch_id: z.number().int().positive().nullable(),
});

export const orderMoveItemsResponseSchema = z.object({
  source: orderDetailSchema.nullable(),
  target: orderDetailSchema,
});

export const sellerBatchParamsSchema = z.object({
  batchId: z.coerce.number().int().positive(),
  sellerId: z.coerce.number().int().positive(),
});

export const sellerBatchSchema = z.object({
  batch_id: z.number().int(),
  seller: z.object({ id: z.number().int(), name: z.string() }),
  created_at: timestampSchema,
  messages: z.array(orderMessageSchema),
  orders: z.array(orderSummarySchema),
});

export type OrderStatus = z.infer<typeof orderStatusSchema>;
export type Confidence = z.infer<typeof confidenceSchema>;
export type OrderItem = z.infer<typeof orderItemSchema>;
export type OrderMessage = z.infer<typeof orderMessageSchema>;
export type OrderSummary = z.infer<typeof orderSummarySchema>;
export type OrderDetail = z.infer<typeof orderDetailSchema>;
export type OrderListQuery = z.infer<typeof orderListQuerySchema>;
export type OrderItemsBody = z.infer<typeof orderItemsBodySchema>;
export type OrderBranchBody = z.infer<typeof orderBranchBodySchema>;
export type OrderMoveItemsBody = z.infer<typeof orderMoveItemsBodySchema>;
export type OrderMoveItemsResponse = z.infer<typeof orderMoveItemsResponseSchema>;
export type MessageKind = z.infer<typeof messageKindSchema>;
export type SellerBatchParams = z.infer<typeof sellerBatchParamsSchema>;
export type SellerBatch = z.infer<typeof sellerBatchSchema>;
