import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import * as utils from '../src/utils.js';

const dir = mkdtempSync(join(tmpdir(), 'test-redirection-'));
after(() => rmSync(dir, { recursive: true, force: true }));

test('YAML preserves redirect URLs and per-redirect options', () => {
	const path = join(dir, 'redirects.yaml');
	writeFileSync(path, `- from: https://example.com/old
  to: https://example.com/new
  ignoreQueryParameters: true
`);
	assert.deepEqual(utils.importYaml(path), [{
		from: 'https://example.com/old',
		to: 'https://example.com/new',
		ignoreQueryParameters: true,
	}]);
});

test('YAML requires a list of redirections', () => {
	const path = join(dir, 'mapping.yaml');
	writeFileSync(path, 'from: https://example.com/old\nto: https://example.com/new');
	assert.throws(() => utils.importYaml(path), /Expected a YAML list of redirections/);
});

// Empty lists exercise the CLI without sending requests.
const cli = fileURLToPath(new URL('../bin/test-redirection.js', import.meta.url));
const yaml = '# Empty redirection plan\n[]';
for (const [file, content, args, status] of [
	['plan.yaml', yaml, [], 0],
	['plan.yml', yaml, [], 0],
	['plan.csv', '', [], 0],
	['plan.json', '[]', [], 0],
	['plan.csv', yaml, ['--parser', 'yaml'], 0],
	['plan.txt', yaml, ['-p', 'yaml'], 0],
	['plan.yaml', yaml, ['--parser', 'json'], 1],
	['plan.yaml', '', ['-p', 'csv'], 0],
	['invalid.yaml', '- from: [', [], 1],
]) {
	test(`${status === 0 ? 'accept' : 'reject'} ${[file, ...args].join(' ')}`, () => {
		const path = join(dir, file);
		writeFileSync(path, content);
		const result = spawnSync(process.execPath, [cli, path, ...args], { encoding: 'utf8' });
		assert.equal(result.status, status, result.stdout + result.stderr);
	});
}
