#!/bin/bash
# run_all.sh PROJECT: 3 runs per version and question set, plus one with the documents in reverse order
set -u; H=$(cd "$(dirname "$0")" && pwd); W=${W:-$PWD}; P=$1
export ANONYMIZED_TELEMETRY=False HAYSTACK_TELEMETRY_ENABLED=False
DS="squad-en xquad-es scifact"; case $P in llamaindex|haystack|langchain) DS="$DS squad-long";; esac
for d in $DS; do for r in 1 2 3 reverse; do for s in old new; do
  x=; [ $r = reverse ] && x=--reverse
  dir=$W/raw/$P/$d/$s; [ $r = reverse ] && dir=$W/raw/$P/$d/$s-reverse
  [ $P = chroma ] && x="$x --embeddings $W/emb/$s"
  [ -s $dir/$r.jsonl ] || $W/env/$P-$s/bin/python -W ignore $H/run.py $P $W/data/built/$d $dir/$r.jsonl $x 2>>$W/raw/$P.err
done; done; done
