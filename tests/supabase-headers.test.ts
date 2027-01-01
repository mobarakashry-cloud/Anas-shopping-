import { describe, it, expect } from 'vitest'
import { supabaseAuthHeaders } from '../lib/db'

describe('Supabase auth headers', () => {
  it('new sb_ keys go on apikey only, never Authorization Bearer', () => {
    expect(supabaseAuthHeaders('sb_secret_test')).toEqual({ apikey: 'sb_secret_test' })
    expect(supabaseAuthHeaders('sb_publishable_test')).toEqual({ apikey: 'sb_publishable_test' })
  })

  it('legacy JWT keys go in both apikey and Authorization Bearer', () => {
    expect(supabaseAuthHeaders('eyJlegacy.jwt.key')).toEqual({
      apikey: 'eyJlegacy.jwt.key',
      Authorization: 'Bearer eyJlegacy.jwt.key',
    })
  })
})
