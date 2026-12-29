import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8'));
assert.equal(manifest.name, 'dsh-deepseek-wallet-footer');
assert.equal(manifest.version, '1.4.2');
assert.ok(manifest.description.length <= 255, 'npm registry keeps descriptions up to 255 characters intact');
assert.match(manifest.author, /Sudaec/);
assert.match(manifest.author, /DeepSeek/);
assert.equal(manifest.contributors.length, 2, 'both co-authors are credited');
assert.ok(manifest.contributors.some(person => person.name === 'Sudaec'));
assert.ok(manifest.contributors.some(person => /DeepSeek/.test(person.name)));
assert.equal(manifest.private, undefined);
assert.equal(manifest.type, 'module');
assert.equal(manifest.engines.dsh, '^0.3.0-rc.4');
assert.equal(manifest.dsh.bundle.patch, './cordis.patch.yml');
assert.equal(manifest.dsh.client.platform, 'web');
assert.ok(manifest.dsh.client.immediately);
assert.deepEqual(Array.from(manifest.dsh.client.inject), ['@deepseek-ai/dsh-client-ui-settings-account', '@deepseek-ai/dsh-client-ui-sidebar']);
assert.equal(manifest.exports['./locale/*.json'], './locale/*.json');
assert.equal(manifest.exports['./icon'], './icon.svg');
for (const rel of Object.values(manifest.exports)) {
  if (rel.includes('*')) continue;
  assert.ok(fs.existsSync(path.join(root, rel)), 'missing export ' + rel);
}
const theme = JSON.parse(fs.readFileSync(path.join(root, 'locale', 'ru.json'), 'utf8'));
assert.ok(theme.meta.title.includes('DeepSeek'));
assert.ok(theme.meta.description.includes('API-ключи'));
assert.equal(theme.meta.detail, undefined, 'README is the detail document');
const en = JSON.parse(fs.readFileSync(path.join(root, 'locale', 'en.json'), 'utf8'));
assert.ok(en.meta.title.length > 3);
assert.ok(en.meta.description.includes('API keys'));
for (const locale of ['ru', 'en', 'zh', 'es', 'fr', 'de', 'ja', 'pt']) {
  const file = path.join(root, 'locale', locale + '.json');
  assert.ok(fs.existsSync(file), 'missing manager metadata: ' + locale);
  const { meta } = JSON.parse(fs.readFileSync(file, 'utf8'));
  assert.ok(meta.title.length > 3 && !meta.title.includes('\uFFFD'), 'title: ' + locale);
  assert.ok(meta.description.length > 20 && !meta.description.includes('\uFFFD'), 'description: ' + locale);
  assert.equal(meta.detail, undefined, 'README is the detail document: ' + locale);
}
const icon = fs.readFileSync(path.join(root, 'icon.svg'), 'utf8');
assert.match(icon, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="36" height="36" viewBox="0 0 36 36"/);
assert.doesNotMatch(icon, /<script|<image|<foreignObject|\sonload=/i);
assert.ok(Buffer.byteLength(icon) <= 256 * 1024);
const patch = fs.readFileSync(path.join(root, 'cordis.patch.yml'), 'utf8');
assert.match(patch, /name: dsh-deepseek-wallet-footer/);
const cli = fs.readFileSync(path.join(root, 'index.js'), 'utf8');
assert.match(cli, /export function apply/);
for (const needed of ['index.js', 'client.js', 'cordis.patch.yml', 'locale/*.json', 'icon.svg', 'AGENTS.md', 'README.md', 'CHANGELOG.md', 'LICENSE']) {
  assert.ok(manifest.files.includes(needed), 'not packaged: ' + needed);
}
assert.ok(!manifest.files.includes('tests'), 'tests need not be shipped to runtime');
const agents = fs.readFileSync(path.join(root, 'AGENTS.md'), 'utf8');
for (const source of [
  'https://api-docs.deepseek.com/quick_start/pricing/',
  'https://www.gov.cn/',
  'https://www.gov.cn/gongbao/2025/issue_12406/202511/content_7048922.html',
  'https://www.gov.cn/gongbao/2026/issue_13106/202611/content_7086651.html',
]) assert.ok(agents.includes(source), 'agent guide cites source: ' + source);
assert.match(agents, /зашиты в код вручную/i);
assert.match(agents, /не обновляет расписание и не напоминает/i);
assert.match(agents, /CHINA_HOLIDAYS/);
assert.match(agents, /PEAK_WINDOWS/);
for (const credit of ['Александр (Sudaec)', 'DeepSeek']) assert.ok(agents.includes(credit), 'agent guide credits ' + credit);
const license = fs.readFileSync(path.join(root, 'LICENSE'), 'utf8');
assert.match(license, /Copyright \(c\) 2026 Sudaec and DeepSeek AI/);
const code = fs.readFileSync(path.join(root, 'client.js'), 'utf8');
assert.match(code, /обновляются вручную/);
assert.doesNotMatch(code, /REMINDER|scheduleNeedsReview|reminderTitle/, 'no reminder or update fetcher was added');
assert.match(code, /SPENDING_KEY = 'dsh-deepseek-wallet-footer:spending'/);
assert.match(code, /'data-deepseek-wallet-spend-toggle'/);
assert.match(code, /'data-deepseek-wallet-tariff-toggle'/);
assert.match(code, /maxHeight: 'min\(55vh, calc\(100vh - 280px\)\)'/);
assert.match(manifest.description, /spending estimates/i);
assert.match(manifest.description, /tariff settings/i);
console.log('Манифест, локали, значок и состав пакета проверены.');
