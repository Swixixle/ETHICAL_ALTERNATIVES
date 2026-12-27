import test from 'node:test';
import assert from 'node:assert/strict';
import {screenInput} from '../client/src/utils/screenInput.js';

const parse = text => screenInput(text).names;

test('single name and bulk list preserve spelling and suffixes',()=>{
  assert.deepEqual(screenInput('  Nike '),{names:['Nike'],warnings:[]});
  assert.deepEqual(parse("Dove, Target, Nike, Inc., PepsiCo, LLC, 3M"),['Dove','Target','Nike, Inc.','PepsiCo, LLC','3M']);
  assert.deepEqual(parse('Acme, Inc.\r\nApple, Inc.\nThe   North Face\n3M'),['Acme, Inc.','Apple, Inc.','The North Face','3M']);
  assert.deepEqual(parse('Ben & Jerry’s\nBEN & JERRY\'S\n• Dove\nDOVE'),['Ben & Jerry’s','Dove']);
  assert.deepEqual(parse('  \r\n '),[]);
});

test('CSV reads only the chosen column, including quoted and multiline fields',()=>{
  const result=screenInput('\uFEFFAccount ID,Vendor Name,Notes\r\n1,"Nike, Inc.","Secret,\nsecret"\r\n2,"A ""Fine"" Brand",private\n3,"Nike, Inc.",hidden');
  assert.deepEqual(result.names,['Nike, Inc.','A "Fine" Brand']);
  assert.doesNotMatch(JSON.stringify(result),/secret|hidden|private/i);
  assert.deepEqual(parse('sep=;\nID;Supplier_Name;Contact\n1;PepsiCo;A Person'),['PepsiCo']);
  assert.deepEqual(parse('Brand\nDove\nTalenti'),['Dove','Talenti']);
});

test('spreadsheet columns, malformed input and missing headers',()=>{
  assert.deepEqual(parse('Price\tCompanyName\tRep\n50\tDove\tPerson'),['Dove']);
  assert.deepEqual(parse('Nike\tcontact@example.com\nTarget\tMixed data'),['Nike','Target']);
  assert.deepEqual(parse('Name,Email\nPerson,person@example.com'),[]);
  assert.deepEqual(parse('Notes,Company\nA, B, C\nD,Google'),['Google']);
  assert.deepEqual(parse('Company,Name\n"Broken,123'),[]);
  assert.deepEqual(parse('Company,Name\n"Bad"more,123'),[]);
});

test('websites become candidate names without paths or credentials',()=>{
  const result=screenInput('Website,Notes\nhttps://www.nike.com/promo?secret=123,confidential\nshop.faherty.co.uk,other\nhttps://user:pass@target.com,private');
  assert.deepEqual(result.names,['nike','faherty']);
  assert.doesNotMatch(JSON.stringify(result),/secret|user|pass|private/);
  assert.match(result.warnings.join(' '),/domain/);
});

test('invalid, sensitive and oversize fields are skipped',()=>{
  assert.deepEqual(parse('=HIDDEN()\n+Formula\n<script>\nrep@brand.com\n123456\n商店\nNike'),['商店','Nike']);
  assert.deepEqual(parse(null),[]);
  assert.deepEqual(parse('a'.repeat(1_048_577)),[]);
  assert.deepEqual(parse('a'.repeat(161)+'\nBrand'),['Brand']);
});

test('deduplication precedes the cap, and truncation is explicit',()=>{
  const fifty=Array.from({length:50},(_,i)=>'Company '+i);
  assert.deepEqual(screenInput([...fifty,...fifty].join('\n')),{names:fifty,warnings:[]});
  const result=screenInput([...fifty,'Extra company'].join('\n'));
  assert.deepEqual(result.names,fifty);
  assert.match(result.warnings.join(' '),/50/);
});
