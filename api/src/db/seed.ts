import { CATALOG } from '#/db/catalog';
import { db, sql } from '#/db/client';
import { productAliases, products } from '#/db/schema';
import { normalizeText } from '#/lib/text';

for (const [name, aliases] of Object.entries(CATALOG)) {
  const [product] = await db
    .insert(products)
    .values({ name })
    .onConflictDoUpdate({ target: products.name, set: { name } })
    .returning({ id: products.id });
  if (!product || aliases.length === 0) {
    continue;
  }
  await db
    .insert(productAliases)
    .values(aliases.map((alias) => ({ productId: product.id, alias: normalizeText(alias) })))
    .onConflictDoNothing();
}

console.info(`Catálogo cargado: ${Object.keys(CATALOG).length} productos.`);
await sql.end();
