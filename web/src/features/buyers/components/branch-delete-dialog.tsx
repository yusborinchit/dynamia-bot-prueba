import type { Branch } from '@wsp/contracts';
import { X } from 'lucide-react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '#/components/ui/alert-dialog';
import { useDeleteBranchMutation } from '#/features/buyers/mutations/use-branch-mutations';

type Props = {
  branch: Branch;
};

export default function BranchDeleteDialog({ branch }: Props) {
  const mutation = useDeleteBranchMutation();

  function handleConfirm() {
    mutation.mutate(branch.id);
  }

  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>
        <button
          type="button"
          aria-label={`Borrar cliente ${branch.name}`}
          className="rounded-full p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
        >
          <X className="size-3.5" />
        </button>
      </AlertDialogTrigger>
      <AlertDialogContent>
        <div className="flex flex-col gap-2">
          <AlertDialogTitle>Borrar cliente</AlertDialogTitle>
          <AlertDialogDescription>
            Se borra "{branch.name}" con sus alias. Si ya tiene pedidos no se puede borrar.
          </AlertDialogDescription>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={handleConfirm}>Borrar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
