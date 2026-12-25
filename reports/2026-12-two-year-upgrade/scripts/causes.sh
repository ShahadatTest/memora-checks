#!/bin/bash
# One old behaviour switched back at a time. Run from the work folder, after run_all.sh.
H=$(cd "$(dirname "$0")" && pwd); RX='bm25_tokenization_regex="(?u)\\b\\w\\w+\\b"'
l(){ v=$1; n=$2; shift 2; for d in squad-en xquad-es scifact; do env/lancedb-$v/bin/python $H/run.py lancedb data/built/$d raw/causes/lancedb/$d/$n/1.jsonl "$@"; done; }
l new new-stem-off --set stem=false; l new new-stop-off --set remove_stop_words=false; l new new-fold-off --set ascii_folding=false
l new new-all3-off --set stem=false --set remove_stop_words=false --set ascii_folding=false
l old old-native --set use_tantivy=false
l old old-native-all3 --set use_tantivy=false --set stem=true --set remove_stop_words=true --set ascii_folding=true
for d in squad-en xquad-es scifact squad-long; do
  env/haystack-new/bin/python $H/cause_haystack.py $H/run.py haystack data/built/$d raw/causes/haystack/$d/new-old-formula/1.jsonl
  env/haystack-new/bin/python $H/cause_haystack.py $H/run.py haystack data/built/$d raw/causes/haystack/$d/new-old-formula-and-regex/1.jsonl --set "$RX"
done
for d in squad-en xquad-es scifact; do env/chroma-old/bin/python $H/run.py chroma data/built/$d raw/causes/chroma/$d/old-ef100/1.jsonl --embeddings emb/old --set 'metadata={"hnsw:search_ef":100}'; done
