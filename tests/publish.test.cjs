'use strict';
const assert=require('node:assert/strict');
const {promote}=require('../scripts/publish-dashboard.cjs');
const sha='b'.repeat(40),base='a'.repeat(40);
const run={id:7,status:'completed',conclusion:'success',path:'.github/workflows/validate.yml',head_sha:sha,head_branch:'dashboard-verified',event:'push'};
const jobs=['validate','geography','browser','firefox','webkit','visual'].map(name=>({name,head_sha:sha,run_id:7,conclusion:'success'}));
let writes=0;
function fixture(current=run,results=jobs,mergeBase=base){
  return (url,...flags)=>{
    if(url.startsWith('git/ref/'))return {object:{sha:url.endsWith('/main')?base:sha}};
    if(url.startsWith('compare/'))return {status:'ahead',merge_base_commit:{sha:mergeBase}};
    if(url.startsWith('actions/workflows/'))return {workflow_runs:[current]};
    if(url.startsWith('actions/runs/'))return {jobs:results,total_count:results.length};
    assert.equal(url,'git/refs/heads/main');
    assert.deepEqual(flags,['-X','PATCH','-f','sha='+sha,'-F','force=false']);
    writes++;return {object:{sha}};
  };
}
assert.equal(promote(sha,undefined,fixture()).published,false);
for(const fake of [fixture(null),fixture({...run,conclusion:'failure'}),fixture({...run,head_sha:base}),
  fixture({...run,event:'pull_request'}),fixture(run,jobs.slice(1)),fixture(run,jobs,sha),
  fixture(run,[...jobs,{...jobs[0],conclusion:'skipped'}])])assert.throws(()=>promote(sha,'--publish',fake));
assert.equal(writes,0);
assert.equal(promote(sha,'--publish',fixture()).published,true);
assert.equal(writes,1);
