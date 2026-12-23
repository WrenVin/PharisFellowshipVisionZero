// Run the reviewed copy of this file on main with an authenticated GitHub CLI.
// Only promote a named, tested, fast-forward candidate, never the current checkout.
'use strict';
const {execFileSync}=require('node:child_process');
const repo='WrenVin/PharisFellowshipVisionZero';
const candidate='dashboard-verified';
function ensure(value,msg){if(!value)throw Error(msg);}
function approved(run,jobs,sha){
  ensure(run?.event==='push'&&run.head_branch===candidate&&run.head_sha===sha&&
    run.path==='.github/workflows/validate.yml'&&run.status==='completed'&&run.conclusion==='success',
    'Missing successful validation for the exact candidate');
  ensure(['validate','browser','geography','firefox','webkit','visual'].every(name=>jobs.some(job=>job.name===name))&&
    jobs.every(job=>job.conclusion==='success'&&job.head_sha===sha&&job.run_id===run.id),
    'Validation jobs missing, incomplete or unsuccessful');
}
function api(path,...flags){
  return JSON.parse(execFileSync('gh',['api','--hostname','github.com','repos/'+repo+'/'+path,...flags],{encoding:'utf8'}));
}
function promote(sha,flag,request=api){
  ensure(/^[a-f0-9]{40}$/.test(sha)&&(!flag||flag==='--publish'),'Usage: node scripts/publish-dashboard.cjs SHA [--publish]');
  const head=b=>request('git/ref/heads/'+b).object.sha;
  const base=head('main');
  ensure(head(candidate)===sha&&base!==sha,'Candidate changed or already released');
  const delta=request('compare/'+base+'...'+sha);
  ensure(delta.status==='ahead'&&delta.merge_base_commit.sha===base,'Candidate must include current main');
  const run=request('actions/workflows/validate.yml/runs?branch='+candidate+'&event=push&head_sha='+sha+'&per_page=1').workflow_runs[0];
  ensure(run,'No validation run for candidate');
  const jobs=request('actions/runs/'+run.id+'/jobs?filter=latest&per_page=100');
  ensure(jobs.total_count===jobs.jobs.length,'Incomplete job listing');
  approved(run,jobs.jobs,sha);
  ensure(head('main')===base&&head(candidate)===sha,'Branch changed during verification');
  if(flag==='--publish'){
    const ref=request('git/refs/heads/main','-X','PATCH','-f','sha='+sha,'-F','force=false');
    ensure(ref.object.sha===sha,'Unexpected published commit');
  }
  return {published:flag==='--publish',base,sha,validation:run.html_url};
}
if(require.main===module)console.log(promote(...process.argv.slice(2,4)));
module.exports={approved,promote};
