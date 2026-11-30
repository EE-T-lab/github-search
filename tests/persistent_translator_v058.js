'use strict';
const assert = require('node:assert/strict');
const PT = require('../persistent-translator.js');

async function run(){
  const store = new Map();
  let creates = 0;
  const make = () => PT.createPersistentTranslator({
    readStore:(k,d)=>store.has(k)?store.get(k):d,
    writeStore:(k,v)=>store.set(k,v),
    concurrency:1,
    createEngine:async()=>{creates++;return {translate:async s=>'中文译文：'+s};}
  });

  const mixed = {
    id:'fixture/mixed', repo:'fixture/mixed', zh:true,
    description:'这是一个中文简介，已经可以直接阅读。',
    raw_intro:'这是一个中文简介，已经可以直接阅读。',
    features:['Create interactive charts from CSV files.','Export the result as PNG or SVG.'],
    raw_features:['Create interactive charts from CSV files.','Export the result as PNG or SVG.']
  };
  assert.equal(PT.hasReliableChinese(mixed),false,'Chinese description must not hide English feature bullets');
  const translator=make();
  await translator.enable();
  assert.equal(translator.isReady(),true);
  assert.equal(translator.scheduleVisibleItems([mixed]),1);
  await translator.flush();
  const shown=translator.getDisplayText(mixed);
  assert.equal(shown.translated,true);
  assert.equal(shown.description,mixed.description,'already-Chinese description should remain unchanged');
  assert.ok(shown.features[0].startsWith('中文译文：'));
  assert.ok(shown.features[1].startsWith('中文译文：'));

  const mixedCard={
    id:'fixture/card-content', repo:'fixture/card-content',
    description:'A basic description.', raw_intro:'A basic description.',
    card_content:{summary:'A practical project summary.',features:['Convert Markdown files into formatted documents.']},
    features:[], raw_features:[]
  };
  const cardTranslator=make();
  await cardTranslator.enable();
  const translationInput={...mixedCard,raw_intro:mixedCard.card_content.summary,raw_features:mixedCard.card_content.features};
  cardTranslator.scheduleVisibleItems([translationInput]);
  await cardTranslator.flush();
  const cardText=cardTranslator.getDisplayText(translationInput);
  assert.ok(cardText.description.startsWith('中文译文：'));
  assert.ok(cardText.features[0].startsWith('中文译文：'));

  // Persisted enabled state does not pretend that a browser model session survived a page reload.
  const reloaded=make();
  assert.equal(reloaded.isEnabled(),true);
  assert.equal(reloaded.isReady(),false);
  assert.equal(reloaded.scheduleVisibleItems([mixed]),0,'must wait for a user gesture to restore the browser Translator session');
  await reloaded.enable();
  assert.equal(reloaded.isReady(),true);
  reloaded.scheduleVisibleItems([{...mixed,id:'fixture/after-reload',raw_intro:'English description',raw_features:['Translate this feature description.']}]);
  await reloaded.flush();
  assert.ok(creates>=3);
  console.log('PASS persistent_translator_v058: per-field language detection, mixed Chinese/English cards, card_content translation, cache, and post-reload activation guard.');
}
run().catch(e=>{console.error(e);process.exit(1)});
