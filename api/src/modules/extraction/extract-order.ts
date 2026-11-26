import { confidenceSchema, unitSchema } from '@wsp/contracts';
import { generateText, type LanguageModel, Output } from 'ai';
import { z } from 'zod';
import { env } from '#/config/env';
import {
  type BranchEntry,
  buildContext,
  buildConversation,
  type CatalogEntry,
  type ConversationEntry,
  EXTRACTION_INSTRUCTIONS,
} from './prompt';

const extractionSchema = z.object({
  orders: z.array(
    z.object({
      branch_id: z.number().int().nullable(),
      branch_label: z.string().nullable(),
      notes: z.string().nullable(),
      items: z.array(
        z.object({
          product_id: z.number().int().nullable(),
          source: z.number().int(),
          raw_text: z.string(),
          quantity: z.number().positive(),
          unit: unitSchema,
          confidence: confidenceSchema,
        }),
      ),
    }),
  ),
});

type RawOrder = z.infer<typeof extractionSchema>['orders'][number];

export type ExtractedItem = Omit<RawOrder['items'][number], 'source'> & {
  source_message_id: number | null;
};
export type ExtractedOrder = Omit<RawOrder, 'items'> & { items: ExtractedItem[] };

function knownIdOrNull(id: number | null, known: Set<number>): number | null {
  return id !== null && known.has(id) ? id : null;
}

export async function extractOrders(input: {
  model: LanguageModel;
  catalog: CatalogEntry[];
  branches: BranchEntry[];
  entries: ConversationEntry[];
}): Promise<ExtractedOrder[]> {
  const { output } = await generateText({
    model: input.model,
    instructions: EXTRACTION_INSTRUCTIONS,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: buildContext(input.catalog, input.branches) },
          ...buildConversation(input.entries),
        ],
      },
    ],
    output: Output.object({ schema: extractionSchema }),
    reasoning: env.AI_REASONING,
    timeout: 300_000,
  });

  const productIds = new Set(input.catalog.map((entry) => entry.id));
  const branchIds = new Set(input.branches.map((entry) => entry.id));
  return output.orders
    .map((order) => ({
      ...order,
      branch_id: knownIdOrNull(order.branch_id, branchIds),
      items: order.items.map(({ source, ...item }) => ({
        ...item,
        product_id: knownIdOrNull(item.product_id, productIds),
        source_message_id: input.entries[source - 1]?.messageId ?? null,
      })),
    }))
    .filter((order) => order.items.length > 0);
}
