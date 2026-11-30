const modules = [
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
];

module.exports = {
  forbidden: modules.map((moduleName) => ({
    name: `no-${moduleName}-imports-other-module-internals`,
    severity: 'error',
    comment: 'Module code may import another module only through its index.ts.',
    from: {
      path: `^apps/api/src/modules/${moduleName}/`,
    },
    to: {
      path: `^apps/api/src/modules/(?!${moduleName}/)[^/]+/(?!index\\.ts$).+`,
    },
  })),
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
  },
};
