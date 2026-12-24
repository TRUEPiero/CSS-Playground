/// <reference types="bun" />
import { describe, expect, test } from 'bun:test'
import {
  advance,
  applicable,
  compose,
  createStyle,
  matches,
  migrate,
  replaceCss,
  updatesFor,
} from '../../src/library'
import { appendRule, parseSheet, rulesOf, setProperty, toggleRule } from '../../src/stylesheet'
import { splitState, withState, interval } from '../../src/conditions'
import { importCss } from '../../src/files'
import { colorAt, cssError, formatCss } from '../../src/editorTools'
import { EditorState } from '@codemirror/state'
import { css } from '@codemirror/lang-css'

test('palette only replaces CSS colors and retains alpha', () => {
  const doc = '#abc { --accent: #abc8; color: #292929; }'
  function at(anchor: number, head = anchor) {
    return colorAt(EditorState.create({ doc, selection: { anchor, head }, extensions: [css()] }))
  }
  expect(at(doc.length)).toBeUndefined()
  expect(at(2)).toBeUndefined()
  expect(at(0, doc.length)).toBeUndefined()
  expect(at(doc.indexOf('#abc8'))?.alpha).toBe('88')
  expect(at(doc.indexOf('#abc8') + 5)?.rgb).toBe('#aabbcc')
  expect(at(doc.indexOf('#292929') + 3)?.rgb).toBe('#292929')
})

test('stray color after a rule gets one short diagnostic', () => {
  const invalid = ':root { --color: #fff; }#292929'
  expect(() => parseSheet(invalid)).toThrow()
  try { parseSheet(invalid) } catch (error) {
    expect(cssError(error)).toContain('лишний #292929')
    expect(cssError(error)).not.toContain('\n')
  }
})

describe('URL и библиотека', () => {
  const item = createStyle('localhost:3050')
  item.include = [
    'localhost:3050/project/*',
    '*.example.org/*',
    '*/bitrix/admin/*',
    're:^https://shop\\.test/p/\\d+$',
  ]
  item.exclude = ['*/bitrix/admin/login/*']
  const cases: [string, boolean][] = [
    ['http://localhost:3050/project/117', true],
    ['http://localhost:3000/project/117', false],
    ['http://localhost:3050/settings', false],
    ['https://example.org/a', true],
    ['https://a.example.org/a', true],
    ['https://falseexample.org/a', false],
    ['https://test.com/bitrix/admin/a', true],
    ['https://test.com/bitrix/admin/login/a', false],
    ['https://shop.test/p/42', true],
    ['https://shop.test/p/aa', false],
  ]
  for (const [url, result] of cases) test(url, () => expect(matches(item, new URL(url))).toBe(result))

  test('migration preserves undo and disabled state', () => {
    const history = advance(item.history, { css: 'p{}', enabled: false })
    const saved = migrate('localhost', history)
    expect(saved.history).toEqual(history)
    expect(matches(saved, new URL('http://localhost:3000/'))).toBe(true)
  })
  test('switching a theme keeps add-ons and rejects stale writes', () => {
    const addon = { ...createStyle('a'), kind: 'addon' as const }
    const a = createStyle('a')
    const b = createStyle('a')
    const changed = updatesFor([a, addon], b)
    expect(changed.map((i) => i.history.present.enabled)).toEqual([true, false])
    expect(() => updatesFor(changed, b)).toThrow()
  })
  test('priority and local preview', () => {
    const a = createStyle('a')
    const b = createStyle('a')
    a.priority = 2
    a.history.present.css = 'a{}'
    b.history.present.css = 'b{}'
    const list = applicable([a, b], new URL('https://a/'))
    expect(compose(list)).toBe('b{}\n\na{}')
    expect(compose(list, a.id, { css: 'p{}', enabled: true })).toBe('b{}\n\np{}')
  })
  test('snapshot and undo limit', () => {
    let a = createStyle('a')
    for (let i = 0; i < 30; i++) a = replaceCss(a, 'p{order:' + i + '}', 'import')
    expect(a.history.past.length).toBe(20)
    expect(a.versions[0].css).toBe(a.history.past.at(-1)!.css)
  })
})

test('media, states and disabled rule round-trip', () => {
  const root = parseSheet('/* c */')
  const rule = appendRule(root, withState('.card', ':hover'), interval(0, 479))
  setProperty(rule, 'display', 'grid', true)
  toggleRule(rule, true)
  const saved = rulesOf(parseSheet(root.toString()))[0]
  expect(saved.enabled).toBe(false)
  expect(saved.media).toContain('479px')
  expect(splitState(saved.rule.selector).base).toBe('.card')
  toggleRule(saved.rule, false)
  expect(() => interval(100, 50)).toThrow()
})
test('keeps fallbacks and declaration order', () => {
  const root = parseSheet('a{display:block;display:grid;color:red}')
  setProperty(rulesOf(root)[0].rule, 'display', 'flex', false)
  expect(root.toString()).toContain('display:block;display:flex;color:red')
})
test('import, invalid file and format', async () => {
  expect(() => importCss('p{}', 'p{', true)).toThrow()
  expect(importCss('p{}', 'b{}', false)).toBe('p{}\n\nb{}')
  expect(await formatCss('.x{color:red}')).toContain('color: red;')
})

test('import on another host leaves source and nested CSS intact', () => {
  const css =
    '/* shared */ :root{--accent:red} @media (min-width:1px){.x{color:var(--accent)!important}}'
  const source = replaceCss(createStyle('one.test'), css, 'source')
  const target = replaceCss(createStyle('two.test'), importCss('', css, true), 'import')
  expect(target.history.present.css).toBe(css)
  expect(target.history.past[0].css).toBe('')
  expect(source.history.present.css).toBe(css)
  expect(applicable([source, target], new URL('https://one.test/'))).toEqual([source])
})
test('selector splitting keeps groups and pseudo-elements', () => {
  expect(withState('a,b', ':focus')).toBe(':is(a,b):focus')
  expect(splitState('.card::after')).toEqual({ base: '.card', state: '::after' })
})
