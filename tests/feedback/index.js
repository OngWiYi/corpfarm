'use strict'
// `node --test tests/feedback` hands node the directory itself; loading it requires every test file here.
const fs = require('fs')
const path = require('path')
for (const f of fs.readdirSync(__dirname)) if (/\.test\.js$/.test(f)) require(path.join(__dirname, f))
