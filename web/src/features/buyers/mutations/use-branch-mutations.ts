import { useMutation, useQueryClient } from '@tanstack/react-query';
import type { Branch, BranchBody } from '@wsp/contracts';
import { toast } from '#/components/ui/toast';
import { createBranch, deleteBranch, updateBranch } from '#/features/buyers/api/buyers';
import { buyerKeys } from '#/features/buyers/queries/buyers';

type SaveVariables = { buyerId: number; id: number | null; body: BranchBody };

function saveBranch({ buyerId, id, body }: SaveVariables): Promise<Branch> {
  return id === null ? createBranch({ buyerId, body }) : updateBranch({ id, body });
}

function useInvalidateBranches() {
  const queryClient = useQueryClient();

  return async function invalidate() {
    await queryClient.invalidateQueries({ queryKey: buyerKeys.all });
    await queryClient.invalidateQueries({ queryKey: ['orders'] });
  };
}

export function useSaveBranchMutation() {
  const invalidate = useInvalidateBranches();

  async function handleSuccess(_branch: Branch, variables: SaveVariables) {
    await invalidate();
    toast.success(variables.id === null ? 'Cliente agregado.' : 'Cliente guardado.');
  }

  return useMutation({ mutationFn: saveBranch, onSuccess: handleSuccess });
}

export function useDeleteBranchMutation() {
  const invalidate = useInvalidateBranches();

  async function handleSuccess() {
    await invalidate();
    toast.success('Cliente borrado.');
  }

  function handleError(error: Error) {
    toast.error(error.message);
  }

  return useMutation({ mutationFn: deleteBranch, onSuccess: handleSuccess, onError: handleError });
}
