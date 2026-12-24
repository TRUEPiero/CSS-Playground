/// <reference types="bun" />
import { expect, test } from 'bun:test'
import { exportStyles } from '../../src/exportStyles'
import { parseSheet } from '../../src/stylesheet'

const css = '.product-card { display: flex; padding: 17px; color: #123456; border-radius: 12px }'
const root = parseSheet(css)

test('SCSS nests a class suffix and preserves source CSS', () => {
  expect(exportStyles(root, -1, 'SCSS').text).toContain('&-card')
  expect(exportStyles(root, -1, 'CSS').text).toBe(css)
})
test('React export keeps units and custom properties', () => {
  const result = exportStyles(
    parseSheet('.x { --Brand: red; -webkit-line-clamp: 2; font-size: 15px !important }'),
    0,
    'React'
  )
  expect(result.text).toContain('"--Brand": "red"')
  expect(result.text).toContain('"WebkitLineClamp": "2"')
  expect(result.text).toContain('"fontSize": "15px"')
  expect(result.notes.join(' ')).toContain('!important')
})
test('Tailwind preserves non-standard dimensions and prefixes', () => {
  const result = exportStyles(root, 0, 'Tailwind', 'tw:')
  expect(result.text).toContain('tw:flex tw:[padding:17px]')
  expect(exportStyles(root, 0, 'Tailwind', '', true).text).toContain('[display:flex]')
})
test('CSS retains media conditions and tokens have stable names', () => {
  const responsive = parseSheet('@media (min-width: 800px) { ' + css + ' }')
  expect(exportStyles(responsive, 0, 'CSS').text).toContain('@media (min-width: 800px)')
  expect(exportStyles(root, 0, 'Переменные').text).toContain('--product-card-border-radius: 12px;')
})
