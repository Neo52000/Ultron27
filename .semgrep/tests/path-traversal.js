const fs = require('fs');
const path = require('path');
const { rootPath, inspect } = require('../../intelligence/safe-files.cjs');

const arg = process.argv[2];
// ruleid: cli-input-to-filesystem-path
fs.readFileSync(arg, 'utf8');
// ruleid: cli-input-to-filesystem-path
const p = path.join('/data', arg);

const root = rootPath(process.argv[2]);
// ok: cli-input-to-filesystem-path
fs.opendirSync(root);
// ok: cli-input-to-filesystem-path
fs.readFileSync(inspect(root, [process.argv[3]]), 'utf8');
// ok: cli-input-to-filesystem-path
fs.readFileSync(path.join(__dirname, 'fixture.json'), 'utf8');
