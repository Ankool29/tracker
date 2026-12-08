#!/bin/bash
# Compile Plaits + Rings + Braids (Mutable Instruments, MIT) en mi.wasm
set -e
cd "$(dirname "$0")"
MI=${MI:-eurorack}; SR=${SR:-wasi-sysroot}; RT=${RT:-libclang_rt.builtins-wasm32.a}
SRC="mi.cc $(ls $MI/plaits/dsp/*.cc $MI/plaits/dsp/*/*.cc) $MI/plaits/resources.cc \
 $MI/rings/dsp/fm_voice.cc $MI/rings/dsp/part.cc $MI/rings/dsp/string_synth_part.cc $MI/rings/dsp/string.cc $MI/rings/dsp/resonator.cc $MI/rings/resources.cc \
 $MI/braids/macro_oscillator.cc $MI/braids/analog_oscillator.cc $MI/braids/digital_oscillator.cc $MI/braids/resources.cc \
 $MI/stmlib/utils/random.cc $MI/stmlib/dsp/atan.cc $MI/stmlib/dsp/units.cc"
mkdir -p obj; OBJS=""
for f in $SRC; do o=obj/$(echo $f | tr '/.' '__').o; OBJS="$OBJS $o"
  [ $o -nt $f ] && [ $o -nt mi.cc ] || clang++ --target=wasm32-wasi --sysroot=$SR -O2 -ffast-math -fno-exceptions -fno-rtti -std=c++11 -DTEST -include stdio.h -I$MI -w -c $f -o $o; done
clang++ --target=wasm32-wasi --sysroot=$SR -O2 -Wl,--no-entry -Wl,--export-dynamic -Wl,--initial-memory=16777216 -Wl,--strip-all -mexec-model=reactor $OBJS $RT -o mi.wasm 2>&1 | grep -v "warning" || true
ls -l mi.wasm
