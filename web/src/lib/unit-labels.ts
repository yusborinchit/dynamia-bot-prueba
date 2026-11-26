import type { Unit } from '@wsp/contracts';

export const unitLabels: Record<Unit, string> = {
  lb: 'Libra',
  kg: 'Kg',
  unit: 'Unidad',
  bunch: 'Manojo',
  tray: 'Bandeja',
  carton: 'Cartón',
  crate: 'Caja',
  bag: 'Bolsa',
  dozen: 'Docena',
};

export const unitOptions = Object.entries(unitLabels) as [Unit, string][];
