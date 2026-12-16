import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFile } from 'node:fs/promises'
import { transform } from 'esbuild'

const source = await readFile(new URL('../src/roster.ts', import.meta.url), 'utf8')
const compiled = await transform(source, { loader: 'ts', format: 'esm' })
const { initialRoster, chooseStarter, grantQuizTicket, availableLetters, openLetter, unownedCharacters, parseRoster } = await import(`data:text/javascript;base64,${Buffer.from(compiled.code).toString('base64')}`)

test('new players select one starter, receive one ticket and cannot select again', () => {
  const initial = initialRoster(false, 'rust')
  assert.deepEqual(initial.owned, [])
  const started = chooseStarter(initial, 'javascript')
  assert.deepEqual(started.owned, ['javascript'])
  assert.equal(started.tickets, 1)
  assert.deepEqual(unownedCharacters(started), ['rust', 'c'])
  assert.throws(() => chooseStarter(started, 'c'))
})

test('three distinct solved questions grant the second ticket only once', () => {
  const started = chooseStarter(initialRoster(false, 'rust'), 'rust')
  assert.equal(grantQuizTicket(started, 2), started)
  const awarded = grantQuizTicket(started, 3)
  assert.equal(awarded.tickets, 2)
  assert.equal(awarded.grants.quiz, true)
  assert.equal(grantQuizTicket(awarded, 4), awarded)
})

test('the selected letter unlocks that sender, with no duplicate or stale opens', () => {
  const started = chooseStarter(initialRoster(false, 'rust'), 'rust')
  const letter = { id: 'c', festival: false }
  const first = openLetter(started, letter, 0, '2026-12-16')
  assert.equal(first.pendingReveal, 'c')
  assert.equal(first.tickets, 0)
  assert.deepEqual(first.owned, ['rust', 'c'])
  const last = { id: 'javascript', festival: false }
  assert.throws(() => openLetter(grantQuizTicket(first, 3), last, 3, ''))
  const resumed = { ...first, pendingReveal: null }
  assert.throws(() => openLetter(resumed, last, 0, ''))
  const awarded = grantQuizTicket(resumed, 3)
  assert.throws(() => openLetter(awarded, letter, 3, ''))
  assert.throws(() => openLetter(awarded, { ...letter, festival: true }, 9, ''))
  const complete = openLetter(awarded, last, 3, '2026-12-17')
  assert.deepEqual(complete.owned, ['rust', 'c', 'javascript'])
  assert.deepEqual(unownedCharacters(complete), [])
  assert.equal(complete.tickets, 0)
  assert.throws(() => openLetter({ ...complete, pendingReveal: null }, last, 9, ''))
})

test('legacy records retain unfinished encounters and earn three festival letters at 0, 6 and 9', () => {
  const old = initialRoster(true, 'rust')
  delete old.festival
  old.pendingReveal = 'c'
  const migrated = parseRoster(old)
  assert.equal(migrated.pendingReveal, 'c')
  assert.deepEqual(migrated.festival, [])
  const finish = roster => ({ ...roster, pendingReveal: null })
  const open = (roster, id, solved) => openLetter(roster, { id, festival: true }, solved, '')
  const first = open(finish(migrated), 'rust', 0)
  assert.equal(availableLetters(first, 5), 0)
  assert.throws(() => open(finish(first), 'c', 5))
  assert.throws(() => open(finish(first), 'rust', 9))
  const second = open(finish(first), 'c', 6)
  assert.equal(availableLetters(second, 8), 0)
  const third = open(finish(second), 'javascript', 9)
  assert.equal(availableLetters(third, 20), 0)
  assert.deepEqual(parseRoster(third).festival, ['rust', 'c', 'javascript'])
  assert.deepEqual(third.owned, old.owned)
  assert.deepEqual(third.draws, old.draws)
})

test('existing players retain access to every normal character', () => {
  const migrated = initialRoster(true, 'assembly')
  assert.deepEqual(migrated.owned, ['rust', 'javascript', 'c'])
  assert.equal(migrated.tickets, 0)
  assert.equal(migrated.grants.quiz, true)
  assert.equal(parseRoster(migrated)?.starterId, 'rust')
  assert.equal(parseRoster({ ...migrated, owned: ['rust', 'rust'] }), null)
})
