#!/bin/sh
# Rebuilds every character. usage: build_chars.sh <ara3d-data/assets>
cd "$(dirname "$0")"; export OPENBLAS_NUM_THREADS=1 PYTHONWARNINGS=ignore
O=../game/assets/chars
for g in "alex maya z1" "jun nora z2" "boss z3" "z4 z5"; do python3 build_chars.py "$1" $O $g & done; wait
