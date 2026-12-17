// Run node benchmark.mjs stale.json
import {readFileSync} from 'node:fs'
import assert from 'node:assert/strict'
const {current,retired,before,after,k}=JSON.parse(readFileSync(process.argv[2],'utf8'))
assert(Number.isInteger(k)&&k>=1&&k<=100&&current!==retired)
for(const [stage,list] of Object.entries({before,after})){
 assert(Array.isArray(list)&&[current,retired,...list].every(id=>typeof id==='string'&&id.trim()))
 const top=list.slice(0,k),rank=top.indexOf(current)+1,stale=top.includes(retired)
 console.log(stage,{recall:Number(!!rank),hit:Number(!!rank),rr:rank?1/rank:0,stale})
 if(stage==='after'&&(stale||!rank))process.exitCode=1
}
