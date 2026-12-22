import { expect, test } from 'vitest'
import { double } from './index'

test('doubles a number', () => {
  expect(double(2)).toBe(4)
})
