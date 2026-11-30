export const MODULE_SCHEMAS = [
  'identity',
  'catalog',
  'inventory',
  'search',
  'cart',
  'pricing',
  'order',
  'payment',
  'shipping',
  'loyalty',
] as const;

export type ModuleSchema = (typeof MODULE_SCHEMAS)[number];
