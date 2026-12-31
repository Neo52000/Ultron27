'use strict';
// Optional browser smoke test; requires already installed Playwright and Chromium.
// Never installs dependencies, opens external pages or calls native Tauri commands.
const {chromium}=require('playwright');
const {pathToFileURL}=require('node:url'),path=require('node:path'),assert=require('node:assert/strict'),{createHash}=require('node:crypto');
const {evidenceTemplate}=require('../intelligence/benchmark-kit.cjs');
const {buildReport}=require('../intelligence/report.cjs');
const config={engine:'codex',model:'test-model',version:'1.0',baseCommit:'a'.repeat(40),tokenAccounting:'total-reported',effort:'default',cachePolicy:'fresh-session-provider-cache-not-controlled'};
function sample(){
  const e=evidenceTemplate(config,'synthetic');
  for(const p of e.pairs)for(const arm of ['baseline','candidate'])Object.assign(p[arm],{source:'synthetic',evidenceDigest:createHash('sha256').update(p.fixture+arm).digest('hex'),tokens:arm==='baseline'?1000:800,elapsedMs:1000,qualityChecks:[true,true,true,true],securityChecks:[true,true],freshSession:true,reviewedLocally:true,noBillableApi:true,costCents:0});
  return buildReport(e);
}
(async()=>{
  const browser=await chromium.launch({executablePath:process.env.ULTRON_CHROMIUM_PATH||undefined,headless:true,args:['--disable-background-networking']});
  try{
    const page=await browser.newPage({viewport:{width:1200,height:800}});
    const errors=[],network=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.route(/^https?:\/\//,route=>{network.push(route.request().url());return route.abort();});
    await page.goto(pathToFileURL(path.resolve(__dirname,'../app/index.html')).href);
    const start=await page.evaluate(()=>JSON.stringify(Object.entries(localStorage)));
    await page.locator('nav [data-view="intelligence"]').click();
    assert.equal(await page.locator('#intelligence-results').isVisible(),false);
    async function upload(value){await page.locator('#intelligence-file').setInputFiles({name:'benchmark.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(value))});}
    await upload(sample());await page.locator('#intelligence-results').waitFor({state:'visible'});
    assert.match(await page.locator('#intelligence-proof').textContent(),/SIMULATION/);
    assert.match(await page.locator('#intelligence-tokens').textContent(),/20/);
    assert.equal(await page.locator('#intelligence-decision').textContent(),'Seuils atteints');
    // Simulate small width and verify main view has no horizontal page overflow.
    for(const width of [640,390]){await page.setViewportSize({width,height:800});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=window.innerWidth+1));}
    await page.setViewportSize({width:1200,height:800});
    if(process.env.ULTRON_TEST_SCREENSHOT)await page.screenshot({path:process.env.ULTRON_TEST_SCREENSHOT,fullPage:true});
    const forged=sample();forged.review.deploymentAuthorized=true;await upload(forged);await page.locator('#intelligence-results').waitFor({state:'hidden'});assert.match(await page.locator('#intelligence-status').textContent(),/refusé/);
    await upload(sample());await page.locator('#intelligence-results').waitFor({state:'visible'});await page.locator('#intelligence-clear').click();assert.equal(await page.locator('#intelligence-results').isVisible(),false);
    assert.equal(await page.evaluate(()=>JSON.stringify(Object.entries(localStorage))),start);
    await page.locator('nav [data-view="home"]').click();assert.equal(await page.locator('#home').isVisible(),true);
    assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
    console.log(JSON.stringify({status:'passed',browser:'chromium',syntheticImport:true,forgedApprovalRejected:true,clear:true,unchangedStorage:true,externalRequests:network.length,pageErrors:errors.length,widths:[1200,640,390],tauriTested:false}));
  }finally{await browser.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1;});
