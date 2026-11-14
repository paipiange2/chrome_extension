const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

console.log('Running Manifest & JavaScript Syntax Verification...\n');

const pluginDir = path.resolve(__dirname, '..');

// 1. Validate manifest.json
console.log('1. Checking manifest.json');
const manifestPath = path.join(pluginDir, 'manifest.json');
assert.ok(fs.existsSync(manifestPath), 'manifest.json must exist');

const manifestRaw = fs.readFileSync(manifestPath, 'utf8');
const manifest = JSON.parse(manifestRaw);

assert.strictEqual(manifest.manifest_version, 3, 'Must be Manifest V3');
assert.ok(manifest.name, 'Extension must have a name');
assert.ok(manifest.version, 'Extension must have a version');
assert.ok(manifest.action && manifest.action.default_popup, 'Must specify default_popup');
assert.ok(manifest.background && manifest.background.service_worker, 'Must specify background service_worker');
assert.ok(Array.isArray(manifest.content_scripts), 'content_scripts must be an array');

// Check referenced files exist
const referencedFiles = [
  manifest.action.default_popup,
  manifest.background.service_worker,
  ...manifest.content_scripts.flatMap(cs => cs.js || []),
  ...manifest.content_scripts.flatMap(cs => cs.css || []),
  manifest.action.default_icon['16'],
  manifest.action.default_icon['32'],
  manifest.action.default_icon['48'],
  manifest.action.default_icon['128'],
  manifest.icons['16'],
  manifest.icons['32'],
  manifest.icons['48'],
  manifest.icons['128']
];

for (const file of referencedFiles) {
  const fullPath = path.join(pluginDir, file);
  assert.ok(fs.existsSync(fullPath), `Referenced file must exist: ${file}`);
}
console.log(`  ✓ manifest.json is valid and all ${referencedFiles.length} referenced files exist`);

// 2. JavaScript Syntax Verification
console.log('\n2. Verifying JavaScript Syntax');
const jsFiles = [
  'extractor.js',
  'content.js',
  'background.js',
  'popup.js',
  'test/generate-icons.js',
  'test/test-extractor.js'
];

for (const file of jsFiles) {
  const filePath = path.join(pluginDir, file);
  assert.ok(fs.existsSync(filePath), `File exists: ${file}`);
  const code = fs.readFileSync(filePath, 'utf8');

  // Verify compilation with Node vm
  try {
    new vm.Script(code, { filename: file });
    console.log(`  ✓ Syntax check passed: ${file}`);
  } catch (err) {
    console.error(`  ✗ Syntax error in ${file}:`, err.message);
    throw err;
  }
}

// 3. Verify HTML files
console.log('\n3. Verifying HTML files');
const htmlPath = path.join(pluginDir, 'popup.html');
const htmlContent = fs.readFileSync(htmlPath, 'utf8');
assert.ok(htmlContent.includes('<title>'), 'HTML contains title');
assert.ok(htmlContent.includes('popup.css'), 'HTML links popup.css');
assert.ok(htmlContent.includes('extractor.js'), 'HTML scripts extractor.js');
assert.ok(htmlContent.includes('popup.js'), 'HTML scripts popup.js');
console.log('  ✓ popup.html structure verified');

console.log('\nAll Manifest & Syntax tests PASSED successfully!\n');
