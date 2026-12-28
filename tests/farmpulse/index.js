'use strict'
// `node --test tests/farmpulse` hands node the directory itself; loading it imports every test file here.
const fs = require('fs')
const path = require('path')
const { pathToFileURL } = require('url')
for (const f of fs.readdirSync(__dirname)) if (/\.test\.mjs$/.test(f)) import(pathToFileURL(path.join(__dirname, f)).href)
