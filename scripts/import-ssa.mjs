import { createReadStream } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { createGunzip, gzipSync } from 'node:zlib';

const input = process.argv[2];
if (!input) throw new Error('Usage: node scripts/import-ssa.mjs ssa_baby_names_1880_2025.csv.gz');
const rows = createInterface({ input: createReadStream(input).pipe(createGunzip()) });
const data = {
  Boy: Object.create(null), Girl: Object.create(null),
  history: { Boy: Object.create(null), Girl: Object.create(null) },
};
const years = new Set();
let total = 0;
let first = true;
for await (const line of rows) {
  if (first) {
    if (line.split(',').slice(0, 5).join(',') !== 'year,sex,name,count,rank_within_sex') {
      throw new Error('Unexpected source columns.');
    }
    first = false;
    continue;
  }
  const [year, code, name, amount, rank] = line.split(',');
  const sex = code === 'M' ? 'Boy' : code === 'F' ? 'Girl' : null;
  if (!sex || !/^[0-9]{4}$/.test(year) || !/^[A-Za-z]+$/.test(name)
      || !/^[0-9]+$/.test(amount) || !/^[0-9]+$/.test(rank) || +amount < 5 || +rank < 1) {
    throw new Error('Unexpected SSA row at line ' + (total + 2));
  }
  years.add(+year);
  total++;
  data.history[sex][name.toLowerCase()] = 1;
  if (year === '2025') {
    if (Object.hasOwn(data[sex], name)) throw new Error('Duplicate 2025 name.');
    data[sex][name] = [+rank, +amount];
  }
}
const yearsExpected = Array.from({ length: 146 }, (_, i) => i + 1880);
if (!yearsExpected.every(year => years.has(year)) || years.size !== yearsExpected.length || total !== 2181032) {
  throw new Error('Archive does not match the documented 1880–2025 snapshot.');
}
for (const sex of ['Boy', 'Girl']) {
  const ranks = new Set(Object.values(data[sex]).map(([rank]) => rank));
  if (ranks.size !== Object.keys(data[sex]).length || ranks.size < 500) throw new Error('Incomplete rankings: ' + sex);
}
const output = new URL('../data/', import.meta.url);
await mkdir(output, { recursive: true });
await writeFile(new URL('ssa-2025.json.gz', output), gzipSync(JSON.stringify(data), { level: 9 }));
console.log({ total, years: years.size, boyRanks: Object.keys(data.Boy).length, girlRanks: Object.keys(data.Girl).length });
