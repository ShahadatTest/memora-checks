"""Run python benchmark.py stale.json. Exit 1 for stale or missing current source."""
import json, sys

def sources(retriever, query, framework):
    """Provide a configured retriever and stable versioned source_id metadata."""
    if framework == 'langchain':
        docs = retriever.invoke(query)
    elif framework == 'llamaindex':
        docs = [hit.node for hit in retriever.retrieve(query)]
    else:
        raise ValueError('Choose langchain or llamaindex')
    return [doc.metadata['source_id'] for doc in docs]

def score(ids, current, retired, k):
    if not isinstance(ids,list) or not all(isinstance(i,str) and i.strip() for i in ids):
        raise ValueError("Expected a list of nonempty IDs")
    top=ids[:k]
    return dict(recall=int(current in top),hit=int(current in top),
                rr=1/(top.index(current)+1) if current in top else 0, stale=retired in top)

if __name__=='__main__':
    with open(sys.argv[1],encoding='utf-8') as f:
        case=json.load(f)
    if type(case['k']) is not int or not 1<=case['k']<=100:
        raise ValueError('Expected integer k from 1 to 100')
    if case['current']==case['retired'] or not all(isinstance(case[i],str) and case[i].strip() for i in ['current','retired']):
        raise ValueError('Use distinct version IDs')
    for field in ('before','after'):
        result=score(case[field],case['current'],case['retired'],case['k'])
        print(field,json.dumps(result))
    sys.exit(int(result['stale'] or not result['hit']))
