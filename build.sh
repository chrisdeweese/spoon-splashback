#!/bin/sh
set -eu
cd "$(dirname "$0")"
mkdir -p cache
if [ "$(uname -s)" = Darwin ] && [ -d /Applications/Xcode.app/Contents/Developer ]; then
  export DEVELOPER_DIR=${DEVELOPER_DIR:-/Applications/Xcode.app/Contents/Developer}
fi
case "$(uname -m)" in
  arm64|aarch64) arch=-mcpu=native ;;
  *) arch=-march=native ;;
esac
"${CXX:-c++}" -std=c++17 -O3 -ffast-math "$arch" fluid.cpp -o cache/fluid
