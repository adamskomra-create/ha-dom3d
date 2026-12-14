#!/bin/sh
# Składa www/app.js z plików src/*.js (kolejność wg nazw).
cd "$(dirname "$0")"
{
  echo "/* Dom - panel domu dla Home Assistant. Zbudowane z src/*.js - nie edytuj ręcznie. */"
  echo "(() => {"
  echo "'use strict';"
  for f in src/*.js; do echo; echo "// ==== $f"; cat "$f"; done
  echo "})();"
} > www/app.js
