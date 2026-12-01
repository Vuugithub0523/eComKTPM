import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const depcruiseCli = fileURLToPath(
  new URL(
    '../node_modules/dependency-cruiser/bin/dependency-cruise.mjs',
    import.meta.url,
  ),
);

function run(command, args) {
  return spawnSync(command, args, { encoding: 'utf8' });
}

function runDependencyCruiser(args) {
  return run(process.execPath, [
    depcruiseCli,
    '--config',
    '.dependency-cruiser.cjs',
    '--output-type',
    'err',
    ...args,
  ]);
}

function report(result) {
  process.stderr.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  if (result.error) {
    process.stderr.write(`${result.error.message}\n`);
  }
}

const sourceCheck = runDependencyCruiser([
  '--exclude',
  '^apps/api/src/modules/.*/__boundary_fixtures__/',
  'apps/api/src/modules',
]);
if (sourceCheck.status !== 0) {
  report(sourceCheck);
  process.exit(sourceCheck.status ?? 1);
}

const schemaCheck = run(process.execPath, [
  'scripts/check-cross-schema-fks.mjs',
]);
if (schemaCheck.status !== 0) {
  report(schemaCheck);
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

const testingImportCheck = runDependencyCruiser([
  'apps/api/src/modules/catalog/__boundary_fixtures__/illegal-testing-import.ts',
]);
const testingImportOutput = `${testingImportCheck.stdout}${testingImportCheck.stderr}`;
if (
  testingImportCheck.status === 0 ||
  !testingImportOutput.includes('no-testing-imports-outside-tests')
) {
  process.stderr.write(
    'Dependency-cruiser did not block a production import from testing/.\n',
  );
  process.stderr.write(testingImportOutput);
  process.exit(1);
}

console.info('Module boundaries and schema migration references are valid.');
