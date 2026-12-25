# Run the Heym template on every change

The [community template](https://heym.run/templates/community/memora-rag-regression-gate) compares two runs that you paste or send. This example collects the new run by itself: it asks your Heym search workflow each test question, sends both runs to the template and fails if an answer got worse.

1. In Heym, import the template. In **Run with cURL**, choose **JWT Token** and create a **Long-lived** execution token. The short-lived default stops working after 15 minutes.
2. Make a search workflow with three nodes: **Input** with a `question` field, your **RAG** node in search mode with `$input.body.question` (use your Input node's label), and a **JSON output mapper** with the key `results` and the value `$rag.results`. Create a long-lived token for it too.
3. Each document needs an ID in its metadata. The script reads `doc_id`, the field that Heym's upsert uses by default. Set `DOC_ID_FIELD` for another one.
4. Write `baseline.json`, a list of `{"question": "...", "expected": "returns-v2"}`. Leave out questions that no document answers, because the RAG node returns its nearest documents even when none fits.
5. Set `HEYM_URL`, `SEARCH_WORKFLOW`, `SEARCH_TOKEN`, `GATE_WORKFLOW` and `GATE_TOKEN`. Run `python heym_check.py baseline.json --save` once and commit the file.
6. Copy `heym_check.py` to the root of your project and `heym-check.yml` to `.github/workflows/`. It runs on pull requests, every night and when Heym starts it. For the last one, use a **Heym Trigger** on `workflow.updated` followed by a **GitHub** node with **Dispatch Workflow**. That event covers every workflow saved in your Heym. Changes to the documents don't raise it, so the nightly run catches those.

It exits with 0 on PASS, 1 on BLOCK and 2 when it could not compare. Only the first document of each search is compared. Your questions and document IDs go to your Heym, not to Memora.

Tested on December 25, 2026 with Heym 0.0.195 running from source, with stand-ins for GitHub and the embedding model.
