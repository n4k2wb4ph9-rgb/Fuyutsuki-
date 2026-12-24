import fs from 'fs';

const anime = 'src/types/anime.ts';
const mock = 'src/data/mockData.ts';

if (!fs.existsSync(anime)) {
  console.error('FATAL: missing ' + anime);
  process.exit(1);
}

fs.mkdirSync('src/data', { recursive: true });

if (!fs.existsSync(mock)) {
  fs.writeFileSync(
    mock,
    [
      '/** Auto-restored barrel. DO NOT DELETE — required for Render builds. */',
      "export * from '../types/anime';",
      "export { default } from '../types/anime';",
      '',
    ].join('\n')
  );
  console.log('prebuild: restored ' + mock);
}

const advisoryOverride = 'src/data/contentAdvisories.override.json';
const advisoryBase = 'src/data/contentAdvisories.json';
for (const f of [advisoryOverride, advisoryBase]) {
  if (!fs.existsSync(f)) {
    fs.writeFileSync(f, '{}\n');
    console.log('prebuild: restored ' + f);
  }
}
