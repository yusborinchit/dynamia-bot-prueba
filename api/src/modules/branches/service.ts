import type { Branch, BranchBody } from '@wsp/contracts';
import { and, asc, eq, inArray } from 'drizzle-orm';
import { db, type Tx } from '#/db/client';
import { branchAliases, branches, buyers, orders } from '#/db/schema';
import { conflict, notFound } from '#/lib/http-error';
import { normalizeText } from '#/lib/text';

export async function listBranches(buyerIds: number[]): Promise<Branch[]> {
  if (buyerIds.length === 0) {
    return [];
  }
  const rows = await db.query.branches.findMany({
    with: { aliases: { columns: { alias: true } } },
    where: inArray(branches.buyerId, buyerIds),
    orderBy: asc(branches.name),
  });
  return rows.map((row) => ({
    id: row.id,
    buyer_id: row.buyerId,
    name: row.name,
    aliases: row.aliases.map((alias) => alias.alias).sort(),
  }));
}

async function findBranch(id: number): Promise<Branch> {
  const [row] = await db.select().from(branches).where(eq(branches.id, id));
  const branch = row ? (await listBranches([row.buyerId])).find((item) => item.id === id) : null;
  if (!branch) {
    throw notFound('Cliente no encontrado.');
  }
  return branch;
}

export function matchBranch(branchList: Branch[], label: string | null): Branch | null {
  const key = label ? normalizeText(label) : '';
  if (!key) {
    return null;
  }
  return (
    branchList.find(
      (branch) => normalizeText(branch.name) === key || branch.aliases.includes(key),
    ) ?? null
  );
}

const MIN_WORD_LENGTH = 4;

function significantWords(value: string): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9]+/)
    .filter((word) => word.length >= MIN_WORD_LENGTH);
}

function sameWord(a: string, b: string): boolean {
  return a.startsWith(b) || b.startsWith(a);
}

export function labelFitsBranch(branch: Branch, label: string | null): boolean {
  if (!label || matchBranch([branch], label)) {
    return true;
  }
  const branchWords = [branch.name, ...branch.aliases].flatMap(significantWords);
  const labelWords = significantWords(label);
  return (
    labelWords.length > 0 &&
    labelWords.every((word) => branchWords.some((branchWord) => sameWord(word, branchWord)))
  );
}

async function assertNameFree(tx: Tx, buyerId: number, name: string, exceptId?: number) {
  const [existing] = await tx
    .select({ id: branches.id })
    .from(branches)
    .where(and(eq(branches.buyerId, buyerId), eq(branches.name, name)));
  if (existing && existing.id !== exceptId) {
    throw conflict('Ese vendedor ya tiene un cliente con ese nombre.');
  }
}

async function replaceAliases(tx: Tx, buyerId: number, branchId: number, aliases: string[]) {
  await tx.delete(branchAliases).where(eq(branchAliases.branchId, branchId));
  const unique = [...new Set(aliases.map(normalizeText))].filter(Boolean);
  if (unique.length === 0) {
    return;
  }
  const taken = await tx
    .select({ alias: branchAliases.alias })
    .from(branchAliases)
    .innerJoin(branches, eq(branches.id, branchAliases.branchId))
    .where(and(eq(branches.buyerId, buyerId), inArray(branchAliases.alias, unique)));
  if (taken.length > 0) {
    throw conflict(
      `Alias ya usados por otro cliente: ${taken.map((row) => row.alias).join(', ')}.`,
    );
  }
  await tx.insert(branchAliases).values(unique.map((alias) => ({ branchId, alias })));
}

export async function createBranch(buyerId: number, body: BranchBody): Promise<Branch> {
  const id = await db.transaction(async (tx) => {
    const [buyer] = await tx.select({ id: buyers.id }).from(buyers).where(eq(buyers.id, buyerId));
    if (!buyer) {
      throw notFound('Vendedor no encontrado.');
    }
    await assertNameFree(tx, buyerId, body.name);
    const [branch] = await tx
      .insert(branches)
      .values({ buyerId, name: body.name })
      .returning({ id: branches.id });
    if (!branch) {
      throw new Error('Branch insert returned no row');
    }
    await replaceAliases(tx, buyerId, branch.id, body.aliases);
    return branch.id;
  });
  return findBranch(id);
}

export async function updateBranch(id: number, body: BranchBody): Promise<Branch> {
  const current = await findBranch(id);
  await db.transaction(async (tx) => {
    await assertNameFree(tx, current.buyer_id, body.name, id);
    await tx.update(branches).set({ name: body.name }).where(eq(branches.id, id));
    await replaceAliases(tx, current.buyer_id, id, body.aliases);
  });
  return findBranch(id);
}

export async function deleteBranch(id: number): Promise<void> {
  const [used] = await db
    .select({ id: orders.id })
    .from(orders)
    .where(eq(orders.branchId, id))
    .limit(1);
  if (used) {
    throw conflict('El cliente tiene pedidos: no se puede borrar.');
  }
  const deleted = await db.delete(branches).where(eq(branches.id, id)).returning();
  if (deleted.length === 0) {
    throw notFound('Cliente no encontrado.');
  }
}

export async function learnBranchAlias(tx: Tx, branchId: number, label: string): Promise<void> {
  const alias = normalizeText(label);
  const [branch] = await tx.select().from(branches).where(eq(branches.id, branchId));
  if (!alias || !branch || normalizeText(branch.name) === alias) {
    return;
  }
  const taken = await tx
    .select({ id: branchAliases.id })
    .from(branchAliases)
    .innerJoin(branches, eq(branches.id, branchAliases.branchId))
    .where(and(eq(branches.buyerId, branch.buyerId), eq(branchAliases.alias, alias)));
  if (taken.length === 0) {
    await tx.insert(branchAliases).values({ branchId, alias });
  }
}
