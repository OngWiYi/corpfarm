'use strict'
// `node --test ui/test` hands node the directory itself; loading it runs every test file here.
for (const f of require('fs').readdirSync(__dirname)) if (/\.test\.js$/.test(f)) require('./' + f)
