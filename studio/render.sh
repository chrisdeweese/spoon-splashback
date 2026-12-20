#!/bin/sh
set -eu
cd "$(dirname "$0")"
if [ -z "${BLENDER:-}" ]; then
  BLENDER=blender
  if [ -x /Applications/Blender.app/Contents/MacOS/Blender ]; then
    BLENDER=/Applications/Blender.app/Contents/MacOS/Blender
  fi
fi
"$BLENDER" -b --factory-startup --disable-autoexec -t 5 --python-exit-code 1 --python studio.py -- "$@"
