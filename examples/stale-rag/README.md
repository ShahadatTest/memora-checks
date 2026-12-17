# Can RAG return stale documents with perfect Recall@2?

[Try the local checker in your browser](https://memora.services/rag-stale-documents?utm_source=github&utm_medium=referral&utm_campaign=stale_rag) · [Versión en español](https://memora.services/es/fuentes-obsoletas-rag?utm_source=github&utm_medium=referral&utm_campaign=stale_rag)

One synthetic query has one current source, policy-v2. It ranks first in both lists. The second result changes from shipping to retired policy-v1. Both lists score 100% Recall@2 and hit rate, with reciprocal rank 1. Only the second includes the retired ID. This is a counterexample to relying on relevance alone. It does not estimate production failure rates.

From a fresh checkout, open the example directory.

~~~sh
git clone --depth 1 https://github.com/danielfullsite/memora-checks.git
cd memora-checks/examples/stale-rag
~~~

Run from this directory with Python 3.10+ or Node 20+. The first command for each runtime should exit 1. The second should exit 0.

~~~sh
python benchmark.py stale.json
python benchmark.py fixed.json
node benchmark.mjs stale.json
node benchmark.mjs fixed.json
~~~

Keep a reviewed current and retired ID, use versioned identifiers, and rerun after each rebuild. Set k to the context depth and compare actual post-filter results. An exact ID test cannot detect paraphrases or multiple retired versions.

## Test stale retrieval after reindexing in LangChain or LlamaIndex

Run one synthetic failure and its fix with no model key. Then use your own retriever locally and repeat after a rebuild. Keep private data out of hosted notebooks.

- [LangChain notebook](https://github.com/danielfullsite/memora-checks/blob/main/examples/stale-rag/langchain-reindex.ipynb) · [Open in Colab](https://colab.research.google.com/github/danielfullsite/memora-checks/blob/main/examples/stale-rag/langchain-reindex.ipynb)
- [LlamaIndex notebook](https://github.com/danielfullsite/memora-checks/blob/main/examples/stale-rag/llamaindex-reindex.ipynb) · [Open in Colab](https://colab.research.google.com/github/danielfullsite/memora-checks/blob/main/examples/stale-rag/llamaindex-reindex.ipynb)

## LangChain and LlamaIndex

In an isolated Python environment, run the adapter test with the versions used for this example.

```sh
python -m pip install langchain-core==1.9.5 llama-index-core==0.14.26
python test_adapters.py
```
The fixtures use synthetic documents and no model. For your configured retriever, call the helper twice, once per revision.

~~~python
from benchmark import sources
ids = sources(retriever, query, "langchain")
# For LlamaIndex use sources(retriever, query, "llamaindex")
~~~

Set source_id in document metadata. Put each list into before or after in your private copy of stale.json. A configured service may receive your query. Do not publish your own exports.

## Run again after the next index build

Keep the query and labels fixed. Save a reviewed list as before, collect fresh ranked IDs as after and run the checker in CI. Test the failing fixture once before relying on the exit status. Review a changed target separately. If the two versions share an ID, include the revision in the ID before comparing.

## Guía rápida en español

Ejecuta los comandos de arriba desde esta carpeta. En stale.json la política retirada ocupa el segundo lugar y el comando devuelve 1. En fixed.json desaparece y devuelve 0. Sustituye los ID sintéticos por alias privados que distingan cada versión. Repite la misma consulta tras reindexar y revisa también el contexto que llega al modelo. No subas tus archivos reales al repositorio.
