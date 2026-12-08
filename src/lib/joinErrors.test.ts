import { describe, expect, it } from 'vitest'
import { joinErrorKey } from './joinErrors'

describe('joinErrorKey', () => {
  it('maps database errors to friendly keys', () => {
    expect(joinErrorKey('invite code not valid or expired')).toBe('errCodeInvalid')
    expect(joinErrorKey('this invite is for another email')).toBe('errCodeEmail')
    expect(joinErrorKey('name required')).toBe('errNameNeeded')
    expect(joinErrorKey('network down')).toBeNull()
  })
})
