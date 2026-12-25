#!/bin/bash
# Same install command, resolved on two dates. Needs uv and Python 3.11.
set -u; OLD=2025-01-01T00:00:00Z; NEW=2026-12-25T00:00:00Z; mkdir -p env
mk(){ n=$1; shift; for s in old new; do d=$OLD; [ $s = new ] && d=$NEW; extra=
 [ $n-$s = lancedb-old ] && extra=tantivy           # its docs asked for it at the time
 [ $n-$s = chroma-new ] && extra='tokenizers<1'     # chroma-core/chroma issue 8097
 uv venv -q -p 3.11 env/$n-$s && VIRTUAL_ENV=$PWD/env/$n-$s uv pip install -q --link-mode copy --exclude-newer $d "$@" $extra && echo "$n-$s ready"; done; }
mk llamaindex llama-index-core llama-index-retrievers-bm25
mk haystack haystack-ai
mk langchain langchain-community langchain-text-splitters rank-bm25
mk lancedb lancedb pandas
mk txtai txtai
mk chroma chromadb
