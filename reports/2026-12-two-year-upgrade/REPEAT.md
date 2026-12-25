# Repeat it
Everything runs on your machine, with no key. About 90 minutes on 4 CPUs, most of it Chroma embeddings.

```sh
mkdir work && cd work && R=/path/to/this/folder
bash $R/scripts/setup.sh                     # twelve environments: six projects, two dates (about 13 GB)
bash $R/scripts/get_data.sh data             # SciFact, SQuAD 1.1 dev, XQuAD es, from their own publishers
python3 $R/scripts/make_data.py data data/built
export W=$PWD
for p in llamaindex haystack langchain lancedb txtai; do bash $R/scripts/run_all.sh $p; done
for s in old new; do for d in xquad-es squad-en scifact; do env/chroma-$s/bin/python $R/scripts/chroma_embed.py data/built/$d emb/$s; done; done
bash $R/scripts/run_all.sh chroma
python3 $R/scripts/report.py raw data/built out   # table and list of lost questions
```

Compare any pair yourself, for example:

```sh
pip install memora-checks==0.1.9
memora-checks raw/lancedb/scifact/old raw/lancedb/scifact/new --k 5
```

- `plan/PLAN.md`: what was fixed before any result, and what changed later.
- `locks/`: every package version used. `raw.tar.xz`: the first 10 results of every question in every run.
- `scripts/cause_*.py`, `scripts/causes.sh` and `raw/causes`: one old behaviour switched back at a time.

Data: SciFact claims CC BY 4.0, abstracts ODC-By 1.0 (Allen Institute for AI). SQuAD 1.1 (Rajpurkar et al.) and XQuAD (Artetxe et al.), CC BY-SA 4.0. `raw.tar.xz` holds questions and paragraph names from them, under the same licenses.
