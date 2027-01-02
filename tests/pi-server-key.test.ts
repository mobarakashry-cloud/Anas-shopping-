import { describe, it, expect } from 'vitest'
import { piServerApiKey } from '@/lib/pi-server-key'

describe('Pi server API key lookup', () => {
  it('prefers PI_API_KEY (current Anas Vercel name)', () => {
    expect(piServerApiKey({ PI_API_KEY: 'a', PI_NETWORK_SERVER_API_KEY: 'b' })).toBe('a')
  })
  it('falls back to PI_NETWORK_SERVER_API_KEY (skillsparkhub name)', () => {
    expect(piServerApiKey({ PI_NETWORK_SERVER_API_KEY: 'b' })).toBe('b')
    expect(piServerApiKey({ PI_API_KEY: '', PI_NETWORK_SERVER_API_KEY: 'b' })).toBe('b')
  })
  it('returns empty when neither is set', () => {
    expect(piServerApiKey({})).toBe('')
  })
})
