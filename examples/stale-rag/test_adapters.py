"""Offline smoke test. Install langchain-core and llama-index-core first."""
from benchmark import sources
from langchain_core.documents import Document
from langchain_core.retrievers import BaseRetriever
from llama_index.core.retrievers import BaseRetriever as IndexRetriever
from llama_index.core.schema import NodeWithScore,TextNode
ids=["policy-v2","policy-v1"]
class Chain(BaseRetriever):
    def _get_relevant_documents(self,query,*,run_manager):
        return [Document(page_content="Test",metadata={"source_id":x}) for x in ids]
class Index(IndexRetriever):
    def _retrieve(self,query_bundle):
        return [NodeWithScore(node=TextNode(text="Test",metadata={"source_id":x})) for x in ids]
for framework,agent in [('langchain',Chain()),('llamaindex',Index())]:
    assert sources(agent,'test',framework)==ids
    print(framework,'OK')
