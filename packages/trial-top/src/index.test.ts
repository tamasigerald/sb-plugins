import { expect, test } from 'vitest'
import { quadruple } from './index'

test('multiplies a number by four', () => {
  expect(quadruple(2)).toBe(8)
})
