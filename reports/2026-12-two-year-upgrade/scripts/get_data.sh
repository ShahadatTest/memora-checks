#!/bin/bash
set -e; D=$1; mkdir -p $D/scifact $D/squad $D/xquad
curl -sfL -o $D/scifact/data.tar.gz https://scifact.s3-us-west-2.amazonaws.com/release/latest/data.tar.gz
curl -sfL -o $D/squad/dev-v1.1.json https://raw.githubusercontent.com/rajpurkar/SQuAD-explorer/master/dataset/dev-v1.1.json
curl -sfL -o $D/xquad/xquad.es.json https://raw.githubusercontent.com/google-deepmind/xquad/master/xquad.es.json
(cd $D && sha256sum -c) <<'S'
11c621288d41ac144d29b13b0f8503b3820b7d6e8b1f6ff24dff335c196d76be  scifact/data.tar.gz
95aa6a52d5d6a735563366753ca50492a658031da74f301ac5238b03966972c9  squad/dev-v1.1.json
dcbae93ec3a9f4b9e78fd834a171d6f96c1a875e10e15b7530b7e4ef4971e37e  xquad/xquad.es.json
S
