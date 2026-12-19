'use strict';
// Smoke test optionnel : microphone synthétique Chromium, IPC Tauri simulé,
// aucun modèle, aucun accès réseau et aucune donnée personnelle.
const { chromium } = require('playwright');
const { pathToFileURL } = require('node:url');
const path = require('node:path');
const assert = require('node:assert/strict');

(async () => {
  const browser = await chromium.launch({
    executablePath: process.env.ULTRON_CHROMIUM_PATH || undefined,
    headless: true,
    args: ['--disable-background-networking', '--use-fake-device-for-media-stream',
      '--use-fake-ui-for-media-stream'],
  });
  try {
    const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
    const errors = [], external = [];
    page.on('pageerror', e => errors.push(String(e)));
    await page.route(/^https?:\/\//, route => {
      external.push(route.request().url()); return route.abort();
    });
    await page.addInitScript(() => {
      window.testVoice = { calls: [], captures: [], allow: true, delayPermission: false };
      const original = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
      navigator.mediaDevices.getUserMedia = async options => {
        const stream = await original(options);
        window.testVoice.captures.push(stream);
        return stream;
      };
      window.__TAURI__ = { core: { invoke: async (method, args) => {
        window.testVoice.calls.push(method);
        if (method === 'list_permissions') {
          if (window.testVoice.delayPermission) await new Promise(resolve => setTimeout(resolve, 300));
          return [{ id: 'voice_listen', label: 'Micro', granted: window.testVoice.allow, risk: 'sensitive' }];
        }
        if (method === 'list_models') return ['local:test'];
        if (method === 'list_projects' || method === 'list_audit') return [];
        if (method === 'transcribe') {
          if (args.wav.length <= 44) throw Error('WAV invalide');
          return 'Ultron, montre les projets.';
        }
        throw Error('IPC inattendu : ' + method);
      }}};
    });
    await page.goto(pathToFileURL(path.resolve(__dirname, '../app/index.html')).href);
    await page.locator('nav [data-view="chat"]').click();
    await page.locator('#model').selectOption('local:test');

    // Relâcher avant le retour d'autorisation ne doit jamais ouvrir le micro.
    await page.evaluate(() => { window.testVoice.delayPermission = true; });
    const ptt = await page.locator('#ptt').boundingBox();
    await page.mouse.move(ptt.x + ptt.width / 2, ptt.y + ptt.height / 2);
    await page.mouse.down(); await page.mouse.up();
    await page.waitForFunction(() => document.getElementById('voice-cancel').disabled);
    await page.waitForFunction(() => !document.getElementById('wake').disabled);
    assert.equal(await page.evaluate(() => window.testVoice.captures.length),0);
    await page.evaluate(() => {window.testVoice.delayPermission = false;});

    // PTT réel avec flux synthétique ; vérification des pistes arrêtées.
    await page.mouse.down();
    await page.waitForFunction(() => document.getElementById('voice-status').textContent.includes('Écoute en cours'));
    await page.waitForTimeout(600);
    await page.mouse.up();
    await page.waitForFunction(() => document.getElementById('prompt').value.includes('Ultron'));
    assert.equal(await page.evaluate(() => window.testVoice.captures.every(s => s.getTracks().every(t => t.readyState === 'ended'))), true);
    await page.locator('#prompt').fill('');

    // Annulation par navigation, puis essai d'un mot d'éveil complet.
    await page.locator('#wake').click();
    await page.waitForFunction(() => document.getElementById('voice-status').textContent.includes('Écoute 10 s'));
    await page.locator('nav [data-view="home"]').click();
    await page.waitForFunction(() => window.testVoice.captures.every(s => s.getTracks().every(t => t.readyState === 'ended')));
    await page.locator('nav [data-view="chat"]').click();
    await page.locator('#wake').click();
    await page.waitForFunction(() => document.getElementById('prompt').value === 'montre les projets.', { }, {timeout: 20000});
    assert.equal(await page.evaluate(() => window.testVoice.captures.every(s => s.getTracks().every(t => t.readyState === 'ended'))),true);
    assert.equal(await page.evaluate(() => window.testVoice.calls.filter(c=>c==='transcribe').length),2);
    assert.equal(await page.evaluate(() => window.testVoice.calls.filter(c=>c==='chat').length),0);
    assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
    console.log(JSON.stringify({status:'passed', syntheticMicrophone:true, simulatedIPC:true, earlyRelease:true,
      pushToTalk:true, cancelOnNavigation:true, wakeDraft:true, tracksClosed:true, autoSend:false, externalRequests:0, pageErrors:0}));
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
