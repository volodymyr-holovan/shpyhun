// Writes public/licenses.txt: the notices of everything that ships inside the app. Both the font licence and
// the MIT one ask for their text to travel with every copy, and a minified bundle carries none.
// Run it after adding or updating a dependency: npm run licenses
import { existsSync, readFileSync, writeFileSync } from 'node:fs';

const read = (pkg) => {
  const at = ['LICENSE', 'LICENSE.md', 'LICENSE.txt'].map((f) => `node_modules/${pkg}/${f}`).find(existsSync);
  if (!at) throw new Error(`no licence text in ${pkg}`);
  // The fonts repeat their notice for every file of the family on one line.
  return readFileSync(at, 'utf8').replace(/\r\n/g, '\n').trim().replace(/^(Copyright \d+ [^(\n]+\(\S+\)) \S.*$/m, '$1');
};
const shipped = Object.keys(JSON.parse(readFileSync('package.json', 'utf8')).dependencies);
const parts = [
  ['Alegreya Sans (fonts)', read('@fontsource/alegreya-sans')],
  ['Alegreya (fonts)', read('@fontsource-variable/alegreya')],
  ...[...shipped, '@preact/signals-core'].sort().map((p) => [p, read(p)]),
  [
    'The narrator of «Мафія»',
    'Generated with OmniVoice (k2-fsa, https://huggingface.co/k2-fsa/OmniVoice), model weights CC BY-NC 4.0: for non-commercial use only.\n' +
      'The Ukrainian voice is «Mykyta» of OpenTTS-UK (https://huggingface.co/datasets/Yehor/opentts-uk), Apache License 2.0.',
  ],
  ['AndroidX libraries (Android app), and the licence of the voice above', read('typescript')],
];
// One text that several parts share is printed once, under all their names.
const byText = new Map();
for (const [name, text] of parts) byText.set(text, [...(byText.get(text) ?? []), name]);
const rule = '='.repeat(78);
const out = ['Third-party parts of the app and their licences', ...[...byText].map(([text, names]) => `${rule}\n${names.join('\n')}\n${rule}\n\n${text}`)].join('\n\n\n');
writeFileSync('public/licenses.txt', `${out}\n`);
console.log(`public/licenses.txt: ${parts.length} parts, ${(out.length / 1024).toFixed(1)} KB`);
