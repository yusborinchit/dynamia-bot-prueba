import { z } from 'zod';

export const branchSchema = z.object({
  id: z.number().int(),
  buyer_id: z.number().int(),
  name: z.string(),
  aliases: z.array(z.string()),
});

export const branchBodySchema = z.object({
  name: z.string().trim().min(1).max(120),
  aliases: z.array(z.string().trim().min(1).max(120)).default([]),
});

export const branchRefSchema = z.object({
  id: z.number().int(),
  name: z.string(),
});

export type Branch = z.infer<typeof branchSchema>;
export type BranchBody = z.infer<typeof branchBodySchema>;
export type BranchRef = z.infer<typeof branchRefSchema>;
