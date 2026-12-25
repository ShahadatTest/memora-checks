# Plan, written before any run on the real question sets
Written 2026-12-25 (UTC), after a 4-document smoke test and after reading the source diffs, and before seeing any result.

## Question
You built a RAG app two years ago and you upgrade. Which questions stop finding their source?

## Projects and versions
Rule: the same `pip install`, resolved on two dates with `uv --exclude-newer`: 2025-01-01 and 2026-12-25. Nobody picked a pair of versions because of its result.
Projects had to be widely used, retrieve on their own machine with their own defaults, need no paid key and no download from huggingface.co (blocked where we ran).

| Project | Install | What we call | Old | New |
|---|---|---|---|---|
| LlamaIndex | llama-index-core llama-index-retrievers-bm25 | BM25Retriever | 0.12.9 / 0.5.0 | 0.14.26 / 0.9.0 |
| Haystack | haystack-ai | InMemoryBM25Retriever | 2.8.0 | 3.6.0 |
| LangChain | langchain-community langchain-text-splitters rank-bm25 | BM25Retriever | 0.3.13 | 0.4.2 |
| LanceDB | lancedb (plus tantivy for the old one, as its docs asked) | create_fts_index + search(query_type="fts") | 0.17.0 | 0.42.1 |
| txtai | txtai | Embeddings(keyword=True) | 8.1.0 | 9.16.0 |
| Chroma | chromadb | add(documents) + query(query_texts), default embedding all-MiniLM-L6-v2 (ONNX, served by Chroma) | 0.6.0 | 1.5.9 |

Chroma new needs `tokenizers<1` to run at all: tokenizers 1.0 came out on 2026-12-24. Reported apart.

## Questions and documents
1. SciFact: 300 dev claims, 5,183 abstracts, expected source = cited abstracts.
2. SQuAD 1.1 dev, English: 300 questions (first 300 by sha256 of the id), every distinct paragraph is a document, expected source = the paragraph it was asked about.
3. XQuAD Spanish: same, 300 questions. Nobody tells the project the language: defaults, as in the quickstart.
4. The SQuAD questions again over whole articles, cut by each framework's own default splitter (only LlamaIndex, Haystack, LangChain have one). Hit = a chunk holds the answer with 30 characters on each side.

## Fixed settings
- Defaults everywhere. We ask for 10 results and judge the first 5 (k = 5).
- 3 runs per version, each in a new process with a new index. One more run with the documents inserted in reverse order, to expose ties; it is reported and does not decide the count.
- LOST = the source was in the first 5 in all 3 old runs and in none of the 3 new ones. FOUND = the opposite. This is what `memora-checks before/ after/ --k 5` does.
- Net effect: exact two-sided sign test on lost against found. We say "got worse" or "got better" only when p < 0.05. Otherwise "moved".
- A question where the search raises an error counts as no results, and the error is reported.
- Every lost question is read by hand, and the cause is looked for by switching one default or one dependency at a time.
- Everything is reported, also when nothing changed or a project got better.

---
# Changes made after the plan (the plan above is untouched)
- The plan says tokenizers 1.0 came out on 2026-12-24. That was 1.0.1; 1.0.0 is from 2026-12-15 (chroma-core/chroma issue 8097).
- LlamaIndex new, whole articles: the first try raised an error because `uv` installs files as hard links and NLTK 3.10.4 refuses to read those (nltk/nltk issue 4034). Same versions installed again with `--link-mode copy`, then run.
- Chroma: after one full run of each version on squad-en (kept in raw/chroma-endtoend), embeddings were made once per version with that version's own default function, saved, and reused in runs 1 to 3 and the reversed one. Each run still builds a new index in a new process. Reason: 12 documents per second on 4 CPUs.
- Cause checks (raw/causes) were chosen after seeing which projects changed. They explain results and do not enter the counts.
