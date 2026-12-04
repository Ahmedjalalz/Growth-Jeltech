import { describe, expect, it } from 'vitest'
import { makeFieldKey, makeSlug, reorderFields } from '../service'

describe('forms service helpers', () => {
  it('generates unique snake_case field keys', () => {
    expect(makeFieldKey('Full Name')).toBe('full_name')
    expect(makeFieldKey('123 Street')).toBe('field_123_street')
    expect(makeFieldKey('Full Name', ['full_name'])).toBe('full_name_2')
  })

  it('generates clean URL slugs', () => {
    const slug = makeSlug('Instant Move Quote!')
    expect(slug).toMatch(/^instant-move-quote-[a-z0-9]{4}$/)
  })

  it('reorders fields safely without mutating the source array', () => {
    const initial = ['a', 'b', 'c']
    expect(reorderFields(initial, 0, 2)).toEqual(['b', 'c', 'a'])
    expect(reorderFields(initial, 2, 1)).toEqual(['a', 'c', 'b'])
    expect(reorderFields(initial, -1, 1)).toEqual(['a', 'b', 'c'])
    expect(initial).toEqual(['a', 'b', 'c'])
  })
})
