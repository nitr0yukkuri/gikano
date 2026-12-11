import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { test } from 'node:test'

const read = async (path) => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'))

test('every character has a well-formed quiz with correct answer indexes', async () => {
  const quizzes = await read('../shared/quizzes.json')
  const profiles = await read('../shared/character-profiles.json')
  const ids = new Set()
  for (const characterId of Object.keys(profiles)) {
    const set = quizzes[characterId]
    assert.ok(set, `${characterId} needs a quiz`)
    for (const kind of ['intro', 'correct', 'wrong']) {
      assert.ok(Array.isArray(set.reactions[kind]) && set.reactions[kind].length > 0 && set.reactions[kind].every((line) => typeof line === 'string' && line.trim()), `${characterId} needs ${kind} reactions`)
    }
    assert.ok(set.questions.length >= 5, `${characterId} needs at least 5 questions`)
    assert.ok(set.questions.some((question) => question.kind === 'spot'), `${characterId} needs a find-the-bug question`)
    const answers = new Set()
    for (const question of set.questions) {
      assert.ok(!ids.has(question.id), `duplicate id ${question.id}`)
      ids.add(question.id)
      for (const field of ['id', 'concept', 'question', 'explanation']) assert.ok(typeof question[field] === 'string' && question[field].trim(), `${question.id} needs ${field}`)
      assert.ok(question.kind === undefined || question.kind === 'choice' || question.kind === 'spot', `${question.id} has an unknown kind`)
      if (question.code !== undefined) assert.ok(typeof question.code === 'string' && question.code.trim(), `${question.id} has empty code`)
      if (question.kind === 'spot') {
        const lines = question.code.split('\n')
        assert.ok(lines.length >= 3, `${question.id} needs at least 3 lines to choose from`)
        assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < lines.length && lines[question.answer].trim(), `${question.id} must point at a non-empty line`)
        assert.equal(question.options, undefined, `${question.id} is a spot question and should not have options`)
      } else {
        assert.ok(question.options.length >= 2 && question.options.length <= 4, `${question.id} needs 2-4 options`)
        assert.equal(new Set(question.options).size, question.options.length, `${question.id} has duplicate options`)
        assert.ok(Number.isInteger(question.answer) && question.answer >= 0 && question.answer < question.options.length, `${question.id} answer is out of range`)
      }
      for (const text of [question.question, question.explanation, ...(question.options ?? [])]) {
        assert.equal((text.match(/`/g) ?? []).length % 2, 0, `${question.id} has an unclosed backtick: ${text}`)
      }
      answers.add(question.answer)
    }
    assert.ok(answers.size > 1, `${characterId} should not always put the answer in the same place`)
  }
})
