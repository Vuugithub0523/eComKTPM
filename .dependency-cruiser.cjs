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
  forbidden: modules
    .map((moduleName) => ({
      name: `no-${moduleName}-imports-other-module-internals`,
      severity: 'error',
      comment:
        'Module code may import another module only through its index.ts.',
      from: {
        path: `^apps/api/src/modules/${moduleName}/`,
      },
      to: {
        path: `^apps/api/src/modules/(?!${moduleName}/)[^/]+/(?!index\\.ts$)(?!testing/).+`,
      },
    }))
    .concat({
      name: 'no-testing-imports-outside-tests',
      severity: 'error',
      comment: 'Testing adapters may only be imported by test files.',
      from: {
        // Test files and helpers inside a module's testing/ folder may import
        // the in-memory adapters; production code may not.
        pathNot: ['\\.(spec|test)\\.ts$', '/testing/'],
      },
      to: {
        path: '^apps/api/src/modules/[^/]+/testing/',
      },
    }),
  options: {
    doNotFollow: {
      path: 'node_modules',
    },
  },
};
