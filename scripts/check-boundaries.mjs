import { spawnSync } from 'node:child_process';

function runDependencyCruiser(args) {
  return spawnSync(
    'pnpm',
    [
      'exec',
      'depcruise',
      '--config',
      '.dependency-cruiser.cjs',
      '--output-type',
      'err',
      ...args,
    ],
    { encoding: 'utf8' },
  );
}

const sourceCheck = runDependencyCruiser([
  '--exclude',
  '^apps/api/src/modules/.*/__boundary_fixtures__/',
  'apps/api/src/modules',
]);
if (sourceCheck.status !== 0) {
  process.stderr.write(sourceCheck.stdout);
  process.stderr.write(sourceCheck.stderr);
  process.exit(sourceCheck.status ?? 1);
}

const schemaCheck = spawnSync('node', ['scripts/check-cross-schema-fks.mjs'], {
  encoding: 'utf8',
});
if (schemaCheck.status !== 0) {
  process.stderr.write(schemaCheck.stdout);
  process.stderr.write(schemaCheck.stderr);
  process.exit(schemaCheck.status ?? 1);
}

const violationCheck = runDependencyCruiser([
  'apps/api/src/modules/catalog/__boundary_fixtures__/illegal-import.ts',
]);
const violationOutput = `${violationCheck.stdout}${violationCheck.stderr}`;
if (
  violationCheck.status === 0 ||
  !violationOutput.includes('no-catalog-imports-other-module-internals')
) {
  process.stderr.write(
    'Dependency-cruiser did not detect the intentional boundary violation.\n',
  );
  process.stderr.write(violationOutput);
  process.exit(1);
}

console.info('Module boundaries and schema migration references are valid.');
