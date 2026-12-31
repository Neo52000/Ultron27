(function(root){'use strict';
const modules=[['CORE','Navigation et conversation locale','Prototype'],['PROJECT','Registre des projets','Prototype'],['SECURITY','Actions et connexions limitées','Prototype'],['COST CONTROL','Aucun fournisseur payant intégré','Prototype'],['MEMORY','Sauvegarde manuelle de la conversation','Prototype'],['VOICE','Commandes et réponses vocales','Prévu'],['DEV','Claude Code et Codex','Prévu'],['RESEARCH','Recherche et veille','Prévu'],['SEO','Référencement','Prévu'],['BUSINESS','Opportunités','Prévu'],['MARKETING','Communication','Prévu'],['AUTOMATION','Tâches contrôlées','Prévu'],['DOCUMENT','Production documentaire','Prévu'],['COMPUTER','Pilotage de l’ordinateur','Prévu'],['PC INTELLIGENCE','Diagnostic local, import des relevés et comparaison','Pilote'],['MARKETPLACE','Extensions','Prévu']];
function validateProject(name,note=''){if(typeof name!=='string'||typeof note!=='string')throw Error('Champs invalides.');name=name.trim();note=note.trim();if(!name||name.length>80||note.length>2000)throw Error('Nom obligatoire (80 caractères maximum), note limitée à 2 000 caractères.');return {name,note};}
function validatePrompt(value){if(typeof value!=='string'||!value.trim()||value.length>12000)throw Error('Instruction obligatoire, 12 000 caractères maximum.');return value.trim();}
function validateModel(value){if(typeof value!=='string'||!/^[a-zA-Z0-9._:/-]{1,200}$/.test(value)||/cloud/i.test(value))throw Error('Modèle non autorisé.');return value;}
function context(messages){return messages.slice(-10).map(({role,content})=>({role,content:content.slice(0,12000)}));}
function snapshot(messages){if(!Array.isArray(messages)||messages.length>100)throw Error('Historique limité à 100 messages.');return messages.map(m=>{if(!m||!['user','assistant'].includes(m.role)||typeof m.content!=='string'||!m.content.trim()||m.content.length>12000)throw Error('Message invalide ou trop long.');return {role:m.role,content:m.content};});}
const api={modules,validateProject,validatePrompt,validateModel,context,snapshot};if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.UltronCore=api;
(function (root) {
  'use strict';
  const modules = [
    ['CORE', 'Navigation et conversation locale', 'Prototype'],
    ['PROJECT', 'Registre des projets', 'Prototype'],
    ['SECURITY', 'Actions et connexions limitées', 'Prototype'],
    ['COST CONTROL', 'Aucun fournisseur payant intégré', 'Prototype'],
    ['MEMORY', 'Sauvegarde manuelle de la conversation', 'Prototype'],
    ['VOICE', 'Commandes et réponses vocales', 'Prévu'],
    ['DEV', 'Claude Code et Codex', 'Prévu'],
    ['RESEARCH', 'Recherche et veille', 'Prévu'],
    ['SEO', 'Référencement', 'Prévu'],
    ['BUSINESS', 'Opportunités', 'Prévu'],
    ['MARKETING', 'Communication', 'Prévu'],
    ['AUTOMATION', 'Tâches contrôlées', 'Prévu'],
    ['DOCUMENT', 'Production documentaire', 'Prévu'],
    ['COMPUTER', 'Pilotage de l’ordinateur', 'Prévu'],
    ['MARKETPLACE', 'Extensions', 'Prévu'],
  ];
  function validateProject(name, note = '') {
    if (typeof name !== 'string' || typeof note !== 'string') throw Error('Champs invalides.');
    name = name.trim();
    note = note.trim();
    if (!name || name.length > 80 || note.length > 2000)
      throw Error('Nom obligatoire (80 caractères maximum), note limitée à 2 000 caractères.');
    return { name, note };
  }
  function validatePrompt(value) {
    if (typeof value !== 'string' || !value.trim() || value.length > 12000)
      throw Error('Instruction obligatoire, 12 000 caractères maximum.');
    return value.trim();
  }
  function validateModel(value) {
    if (
      typeof value !== 'string' ||
      !/^[a-zA-Z0-9._:/-]{1,200}$/.test(value) ||
      /cloud/i.test(value)
    )
      throw Error('Modèle non autorisé.');
    return value;
  }
  function context(messages) {
    return messages
      .slice(-10)
      .map(({ role, content }) => ({ role, content: content.slice(0, 12000) }));
  }
  function snapshot(messages) {
    if (!Array.isArray(messages) || messages.length > 100)
      throw Error('Historique limité à 100 messages.');
    return messages.map((m) => {
      if (
        !m ||
        !['user', 'assistant'].includes(m.role) ||
        typeof m.content !== 'string' ||
        !m.content.trim() ||
        m.content.length > 12000
      )
        throw Error('Message invalide ou trop long.');
      return { role: m.role, content: m.content };
    });
  }
  function encodeWav(samples, sampleRate) {
    if (!samples || !samples.length) throw Error('Audio vide.');
    const out = new Uint8Array(44 + samples.length * 2);
    const v = new DataView(out.buffer);
    const str = (o, s) => {
      for (let i = 0; i < s.length; i++) out[o + i] = s.charCodeAt(i);
    };
    str(0, 'RIFF');
    v.setUint32(4, 36 + samples.length * 2, true);
    str(8, 'WAVEfmt ');
    v.setUint32(16, 16, true);
    v.setUint16(20, 1, true);
    v.setUint16(22, 1, true);
    v.setUint32(24, sampleRate, true);
    v.setUint32(28, sampleRate * 2, true);
    v.setUint16(32, 2, true);
    v.setUint16(34, 16, true);
    str(36, 'data');
    v.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      const x = Math.max(-1, Math.min(1, samples[i]));
      v.setInt16(44 + i * 2, x < 0 ? Math.round(x * 32768) : Math.round(x * 32767), true);
    }
    return out;
  }
  const api = {
    encodeWav,
    modules,
    validateProject,
    validatePrompt,
    validateModel,
    context,
    snapshot,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.UltronCore = api;
})(globalThis);
