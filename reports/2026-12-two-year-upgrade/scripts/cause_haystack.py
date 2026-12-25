"""Run the new Haystack with one old behaviour back: in BM25L, a query word that is missing from a document still adds delta to its score."""
import math, runpy, sys
import haystack.document_stores.in_memory.document_store as m
def old_bm25l(self, query, documents):
    k, b, delta, avg = 1.5, 0.75, 0.5, self._avg_doc_len
    n_corpus = len(self._bm25_attr)
    idf = {t: math.log((n_corpus + 1.0) / (self._freq_vocab_for_idf.get(t, 0) + 0.5)) * int(self._freq_vocab_for_idf.get(t, 0) != 0) for t in self._tokenize_bm25(query)}
    out = []
    for d in documents:
        s = self._bm25_attr[d.id]; score = 0.0
        for t in idf:
            c = s.freq_token.get(t, 0.0) / (1 - b + b * s.doc_len / avg)
            score += idf[t] * (1.0 + k) * (c + delta) / (k + c + delta)
        out.append((d, score))
    return out
m.InMemoryDocumentStore._score_bm25l = old_bm25l
sys.argv = sys.argv[1:]; runpy.run_path(sys.argv[0], run_name="__main__")
