import test from 'node:test'
import assert from 'node:assert/strict'
import { aliases, ownership, resolveAlias } from './resolver.mjs'

test('alias fixture is exact, independent of the ownership fixture', () => {
  assert.equal(Object.keys(aliases).length, 34)
  assert.equal(new Set(Object.values(aliases)).size, 28)
  for (const [name, id] of Object.entries(aliases)) {
    const held = resolveAlias(name, null)
    assert.equal(held.entity_id, id)
    assert.equal(held.actor_scope, null)
    assert.equal(held.parent_id, null)
    assert.equal(held.reason, 'missing_date')
  }
  for (const key of ['toString', 'constructor', '__proto__', null, {}, 'Frito-Lay', 'Philip Morris', 'PepsiCo ']) {
    assert.equal(resolveAlias(key, '2020').reason, 'unknown_alias')
  }
  assert.equal(aliases['Cigna Health and Life Insurance Co.'], aliases['Cigna Health and Life Insurance Company'])
  assert.equal(aliases['Frito-Lay Inc.'], aliases['Frito-Lay, Inc.'])
  assert.equal(aliases['OptumRx'], aliases['OptumRx Inc.'])
  assert.notEqual(aliases['Amazon Services LLC'], aliases['Amazon.com Services LLC'])
  assert.equal(resolveAlias('Amazon Services LLC', '2021-01-01').reason, 'outside_coverage')
  assert.equal(resolveAlias('Pepsi Beverages Company', '2012').reason, 'ownership_unverified')
})

test('each window cites both ends and resolves only one relationship at a time', () => {
  for (const entry of ownership) {
    const names = Object.keys(aliases).filter(k => aliases[k] === entry.entity_id)
    assert.ok(names.length)
    assert.notEqual(entry.entity_id, entry.parent_id)
    assert.ok(entry.effective_from <= entry.effective_to)
    for (const url of [entry.primary_source_url, entry.supporting_source_url]) {
      assert.ok(url.startsWith('https://www.sec.gov/Archives/edgar/data/'))
    }
    for (const name of names) {
      for (const date of [entry.effective_from, entry.effective_to]) {
        assert.deepEqual(resolveAlias(name, date), { ...entry, reason: null })
      }
    }
  }
})

test('full event date uncertainty must fit within a single window', () => {
  const actor = 'Frito-Lay, Inc.'
  assert.equal(resolveAlias(actor, '2018').parent_id, 'pepsico')
  assert.equal(resolveAlias(actor, '2024-02-29').parent_id, 'pepsico')
  for (const value of ['2023-02-29', '2025-02-30', '2024-00', '2024-13', '2025-04-31', '2019-9', '2019-11-00', 2020]) {
    assert.equal(resolveAlias(actor, value).reason, 'invalid_date')
  }
  for (const date of ['2000', '2000-12', '2025-12', '2025', '2025-12-28']) {
    const result = resolveAlias(actor, date)
    assert.equal(result.reason, 'outside_coverage')
    assert.equal(result.parent_id, null)
    assert.equal(result.actor_scope, null)
  }
  assert.equal(resolveAlias("McDonald's USA, LLC", '2015-11').parent_id, 'mcdonalds')
  assert.equal(resolveAlias('PepsiCo', '2022').actor_scope, 'parent')
  assert.equal(resolveAlias('PepsiCo', '2022').parent_id, null)
})

test('a later group relationship cannot replace the party or backdate control', () => {
  for (const year of ['2006', '2009', '2022']) {
    for (const name of ['Philip Morris USA Inc.', 'Philip Morris USA, Inc.']) {
      const match = resolveAlias(name, year)
      assert.equal(match.entity_id, 'philip-morris-usa')
      assert.equal(match.parent_id, 'altria')
    }
  }
  assert.equal(resolveAlias('Philip Morris USA Inc.', '1998-11-01').parent_id, null)
  assert.equal(resolveAlias('Philip Morris Benelux BV', '2025').parent_id, 'philip-morris-international')
  assert.equal(resolveAlias('Philip Morris Benelux BV', '2020').parent_id, null)
  assert.equal(resolveAlias('Sabra Dipping Company, LLC', '2021-03').parent_id, null)
  assert.equal(resolveAlias('Sabra Dipping Company, LLC', '2025-03').parent_id, 'pepsico')
  assert.equal(resolveAlias('Tropicana Products Inc.', '2012-01').parent_id, 'pepsico')
  assert.equal(resolveAlias('Tropicana Products, Inc.', '2025-03').parent_id, null)
})
