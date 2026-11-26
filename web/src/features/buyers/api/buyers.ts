import {
  type Branch,
  type BranchBody,
  type Buyer,
  type BuyerUpdateBody,
  branchSchema,
  buyerListResponseSchema,
  buyerSchema,
} from '@wsp/contracts';
import { apiError } from '#/lib/api/api-error';
import { api } from '#/lib/api/client';

export async function listBuyers(): Promise<Buyer[]> {
  return buyerListResponseSchema.parse(await api.get('buyers').json()).data;
}

export async function updateBuyer({
  id,
  body,
}: {
  id: number;
  body: BuyerUpdateBody;
}): Promise<Buyer> {
  try {
    return buyerSchema.parse(await api.patch(`buyers/${id}`, { json: body }).json());
  } catch (error) {
    throw apiError(error, 'No pudimos guardar el vendedor.');
  }
}

export async function createBranch({
  buyerId,
  body,
}: {
  buyerId: number;
  body: BranchBody;
}): Promise<Branch> {
  try {
    return branchSchema.parse(await api.post(`buyers/${buyerId}/branches`, { json: body }).json());
  } catch (error) {
    throw apiError(error, 'No pudimos crear el cliente.');
  }
}

export async function updateBranch({
  id,
  body,
}: {
  id: number;
  body: BranchBody;
}): Promise<Branch> {
  try {
    return branchSchema.parse(await api.put(`branches/${id}`, { json: body }).json());
  } catch (error) {
    throw apiError(error, 'No pudimos guardar el cliente.');
  }
}

export async function deleteBranch(id: number): Promise<void> {
  try {
    await api.delete(`branches/${id}`);
  } catch (error) {
    throw apiError(error, 'No pudimos borrar el cliente.');
  }
}
