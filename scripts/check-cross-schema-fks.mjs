import { readdir, readFile } from 'node:fs/promises';
import { join, relative, resolve } from 'node:path';

const modulesRoot = resolve('apps/api/src/modules');
const violations = [];

async function visit(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await visit(path);
      continue;
    }
    if (!entry.name.endsWith('.ts')) {
      continue;
    }

    const source = await readFile(path, 'utf8');
    const moduleName = relative(modulesRoot, path).split(/[\\/]/)[0];
    if (!moduleName) {
      continue;
    }

    const crossSchemaReference =
      /\.references\(\s*['"`]([\w"]+)\.[\w"]+\.[\w"]+['"`]\s*\)/g;
    for (const match of source.matchAll(crossSchemaReference)) {
      const referencedSchema = match[1]?.replaceAll('"', '');
      if (referencedSchema && referencedSchema !== moduleName) {
        violations.push(
          `${relative(process.cwd(), path)} references ${referencedSchema} outside schema ${moduleName}`,
        );
      }
    }

    const schemaQualifiedTable =
      /\.inTable\(\s*['"`]([\w"]+)\.([\w"]+)['"`]\s*\)/g;
    for (const match of source.matchAll(schemaQualifiedTable)) {
      const referencedSchema = match[1]?.replaceAll('"', '');
      if (referencedSchema && referencedSchema !== moduleName) {
        violations.push(
          `${relative(process.cwd(), path)} references ${referencedSchema}.${match[2]} outside schema ${moduleName}`,
        );
      }
    }

    const rawReferences = /\bREFERENCES\s+["']?([\w"]+)\.([\w"]+)["']?/gi;
    for (const match of source.matchAll(rawReferences)) {
      const referencedSchema = match[1]?.replaceAll('"', '');
      if (referencedSchema && referencedSchema !== moduleName) {
        violations.push(
          `${relative(process.cwd(), path)} references ${referencedSchema}.${match[2]} outside schema ${moduleName}`,
        );
      }
    }
  }
}

await visit(modulesRoot);

if (violations.length > 0) {
  console.error('Cross-schema foreign key references are forbidden:');
  for (const violation of violations) {
    console.error(`- ${violation}`);
  }
  process.exit(1);
}

console.info('No cross-schema foreign keys found in module migrations.');
