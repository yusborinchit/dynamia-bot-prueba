import type { Buyer } from '@wsp/contracts';
import { Plus } from 'lucide-react';
import { Button } from '#/components/ui/button';
import BranchDeleteDialog from '#/features/buyers/components/branch-delete-dialog';
import BranchFormDialog from '#/features/buyers/components/branch-form-dialog';

type Props = {
  buyer: Buyer;
};

export default function BuyerBranches({ buyer }: Props) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      {buyer.branches.map((branch) => (
        <span
          key={branch.id}
          className="inline-flex items-center gap-1 rounded-full border bg-muted py-0.5 pr-1 pl-3 text-xs"
        >
          <BranchFormDialog
            buyerId={buyer.id}
            branch={branch}
            trigger={
              <button
                type="button"
                title={
                  branch.aliases.length > 0 ? `Alias: ${branch.aliases.join(', ')}` : undefined
                }
                className="hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              >
                {branch.name}
              </button>
            }
          />
          <BranchDeleteDialog branch={branch} />
        </span>
      ))}
      <BranchFormDialog
        buyerId={buyer.id}
        trigger={
          <Button variant="ghost" size="sm" aria-label={`Agregar cliente a ${buyer.name}`}>
            <Plus className="size-4" />
            Cliente
          </Button>
        }
      />
    </div>
  );
}
