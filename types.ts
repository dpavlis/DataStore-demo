import { call } from './store.ts';

interface Schema {
  schemaVersion: number;
  fields: { name: string; type: string; nullable: boolean }[];
}

const NUMBERS = ['integer', 'long', 'number', 'decimal'];

for (const dataset of process.argv.slice(2)) {
  const schema = await call<Schema>('GET', `/datasets/${dataset}/schema`, {
    token: process.env.STORE_OWN_TOKEN,
  });
  const name = dataset.split('.')[1].replace(/(^|_)(\w)/g, (_, start, letter) => letter.toUpperCase());
  console.log(`/** ${dataset}, schema version ${schema.schemaVersion} */`);
  console.log(`export interface ${name} {`);
  for (const field of schema.fields) {
    const type = NUMBERS.includes(field.type) ? 'number' : field.type === 'boolean' ? 'boolean' : 'string';
    console.log(`  ${field.name}: ${type}${field.nullable ? ' | null' : ''};`);
  }
  console.log('}\n');
}
