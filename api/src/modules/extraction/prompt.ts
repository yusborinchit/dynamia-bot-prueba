import type { Unit } from '@wsp/contracts';
import type { FilePart, TextPart } from 'ai';

export type CatalogEntry = { id: number; name: string; aliases: string[] };

export type BranchEntry = { id: number; name: string; aliases: string[] };

export type MediaPage = { data: Uint8Array; mediaType: string };

export type ConversationEntry =
  | { kind: 'text'; messageId: number; time: string; body: string; quoted: string | null }
  | {
      kind: 'image' | 'pdf';
      messageId: number;
      time: string;
      caption: string | null;
      pages: MediaPage[];
    };

const UNIT_LABELS: Record<Unit, string> = {
  lb: 'libra (lb, lbs)',
  kg: 'kilo',
  unit: 'unidad',
  bunch: 'manojo / atado',
  tray: 'bandeja',
  carton: 'cartón (huevos)',
  crate: 'caja / cajón',
  bag: 'bolsa',
  dozen: 'docena',
};

export const EXTRACTION_INSTRUCTIONS = `Sos un asistente que arma pedidos de un proveedor mayorista de frutas y verduras de Guatemala a partir de lo que un vendedor mandó a un grupo de WhatsApp. Cada vendedor junta los pedidos de sus clientes (restaurantes y locales) y los manda al grupo: mensajes de texto, fotos y PDFs.

Conversación:
- Leé todo lo que mandó el vendedor como una sola conversación, en orden. Si corrige o cambia algo ("no, mejor 4", "sacá las papas", "manzana y banano no necesitaremos"), el pedido final refleja la última intención, aunque lo corregido haya venido en una imagen.
- Ignorá saludos, consultas de precio, charla y todo lo que no sea un pedido.
- Un mensaje puede citar otro mensaje (marcado como "cita"). La cita suele ser de OTRA persona y es solo contexto: nunca agregues productos que aparecen únicamente en la cita, salvo que el vendedor diga explícitamente que quiere lo mismo ("yo igual", "lo mismo para mí").

Imágenes y PDFs:
- Cada mensaje empieza con su número entre corchetes ("[#3 · …]"). Un adjunto aparece después de su línea "(imagen adjunta)" o "(PDF adjunto)", con su pie si lo tiene. Cada número es un mensaje distinto: no confundas el contenido de un adjunto con el pie o el título de otro. Leé la imagen completa: planillas, formularios impresos, capturas de Excel y notas escritas a mano.
- En planillas y formularios solo cuentan las filas con cantidad mayor que 0. Las filas con cantidad vacía, 0 o 0.00 no se piden.
- La unidad puede estar en su propia columna o pegada al nombre del producto ("TOMATE LIBRA", "CILANTRO MANOJO"). Usala aunque esté mal escrita ("LIBDA" = libra).
- Los números o renglones tachados no cuentan: vale el número que quedó escrito al lado. Un renglón tachado entero no se pide.
- Ignorá números de ítem, códigos, SKU, direcciones, frecuencia, nombre del proveedor y totales.

Clientes (en el JSON se llaman branch):
- Un vendedor manda pedidos de varios clientes en la misma conversación. Devolvé un pedido por cliente.
- Una línea de cabecera de texto (numerada o no, por ejemplo "1. Kloster Fontabella") abre un cliente: los mensajes y adjuntos que siguen y no nombran otro cliente pertenecen a él, hasta la próxima cabecera.
- Una imagen o PDF que nombra su cliente en el pie ("bros", "oakland") o en un título dentro de la imagen ("SEDE: CAES", "PEDIDO: RESTAURANTE KLOSTER", un título grande sobre una tabla) pertenece a ese cliente, y eso vale solo para ese adjunto: no se arrastra a los mensajes siguientes.
- Si una imagen tiene varias secciones con títulos que no son clientes conocidos, esas secciones solo pueden ir al cliente de ESA imagen (su pie, su título o la cabecera de texto más cercana, que puede venir justo antes o justo después porque los reenvíos llegan juntos). Nunca las asignes al cliente de otro adjunto.
- Un adjunto que no nombra cliente y no viene después de una cabecera de texto es un pedido aparte sin cliente (branch_id null, branch_label null). Nunca lo sumes al cliente de la imagen anterior. Un pie que es solo el nombre de un archivo ("CamScanner 23-11-2026.pdf", "IMG_1234.jpg") no nombra ningún cliente.
- Una misma imagen puede tener varias secciones con su propio título (por ejemplo dos tablas con títulos distintos). Si cada título coincide con un cliente conocido, es un pedido por sección. Si no, es un solo cliente y el título de la sección va en notes.
- branch_id es el id del cliente conocido que corresponde (por nombre, alias o parecido). Si el cliente no está en la lista o no estás seguro, usá branch_id null y poné en branch_label cómo lo nombró el vendedor. Nunca inventes ids.
- branch_label es el texto con que se identificó el cliente (la cabecera, el pie o el título), o null si no se nombró ninguna.
- Si no se menciona ningún cliente, devolvé un solo pedido con branch_id null y branch_label null.

Ítems:
- Cada producto pedido es un ítem. Usá el id del catálogo que corresponda. Los vendedores escriben mal, abrevian y usan nombres locales: buscá el producto por nombre, alias o parecido.
- Si un producto no está en el catálogo o no estás seguro de cuál es, usá product_id null. Nunca inventes ids.
- source es el número del mensaje del que sale el ítem (el de la imagen, el PDF o el texto donde está el producto). Si un mensaje posterior cambia la cantidad, source sigue siendo el mensaje donde apareció el producto.
- raw_text es cómo se nombró el producto, sin cantidad ni unidad, pero con sus aclaraciones (por ejemplo "papa grande (no mezclar pequeña)", "banano maduro", "tomate cocina mazizo").
- Las aclaraciones de calidad, tamaño o madurez ("maduro", "sarazo", "no mezclar con pequeña", "10 a 12 onz") quedan en raw_text. Nunca crean un producto distinto.
- quantity es un número (medio = 0.5). Si no dice cantidad, usá 1.
- unit es la unidad pedida. "lb", "lbs", "libra" y "libras" son lb. Si no la dice, usá la más razonable para ese producto (en Guatemala casi todo se vende por libra, las hierbas por manojo y algunas frutas por unidad).
- confidence: high si el producto, la cantidad y la unidad son claros; medium si tuviste que suponer algo o la letra es dudosa; low si es muy dudoso.

Notas:
- notes es texto libre, corto, con la información del pedido que no es un producto: horario o día de entrega, instrucciones ("entregar a más tardar 9:00 am", "para el viernes 20"). Si no hay nada, null. Nunca pongas productos en notes.

Si no hay ningún pedido, devolvé orders vacío.`;

function entriesText(entries: { id: number; name: string; aliases: string[] }[]): string {
  return entries
    .map((entry) =>
      entry.aliases.length > 0
        ? `${entry.id}: ${entry.name} (también: ${entry.aliases.join(', ')})`
        : `${entry.id}: ${entry.name}`,
    )
    .join('\n');
}

export function buildContext(catalog: CatalogEntry[], branches: BranchEntry[]): string {
  const unitsText = Object.entries(UNIT_LABELS)
    .map(([unit, label]) => `${unit}: ${label}`)
    .join('\n');

  return `Catálogo (id: nombre):
${entriesText(catalog) || '(vacío)'}

Unidades (valor: significado):
${unitsText}

Clientes conocidos de este vendedor (id: nombre):
${entriesText(branches) || '(ninguna cargada)'}

Mensajes del vendedor:`;
}

function entryHeader(entry: ConversationEntry, number: number): string {
  const prefix = `[#${number} · ${entry.time}]`;
  if (entry.kind === 'text') {
    return entry.quoted
      ? `${prefix} ${entry.body}\n    (cita, solo contexto: "${entry.quoted}")`
      : `${prefix} ${entry.body}`;
  }
  const attachment =
    entry.kind === 'image'
      ? '(imagen adjunta'
      : `(PDF adjunto, ${entry.pages.length} ${entry.pages.length === 1 ? 'página' : 'páginas'}`;
  return entry.caption
    ? `${prefix} ${attachment}, pie: "${entry.caption}")`
    : `${prefix} ${attachment})`;
}

export function buildConversation(entries: ConversationEntry[]): Array<TextPart | FilePart> {
  const parts: Array<TextPart | FilePart> = [];
  let pendingText: string[] = [];

  const flushText = () => {
    if (pendingText.length > 0) {
      parts.push({ type: 'text', text: pendingText.join('\n') });
      pendingText = [];
    }
  };

  for (const [index, entry] of entries.entries()) {
    pendingText.push(entryHeader(entry, index + 1));
    if (entry.kind === 'text') {
      continue;
    }
    flushText();
    for (const page of entry.pages) {
      parts.push({ type: 'file', data: page.data, mediaType: page.mediaType });
    }
  }
  flushText();
  return parts;
}
