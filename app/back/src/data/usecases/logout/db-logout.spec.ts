import { DbLogout } from './db-logout'

describe('DbLogout', () => {
  test('revokes only the token from the authenticated logout request', async () => {
    const revokeAccessToken = jest.fn().mockResolvedValue(undefined)
    const sut = new DbLogout({ revokeAccessToken })

    await expect(sut.logout(1, 'fixture-session')).resolves.toBeNull()
    expect(revokeAccessToken).toHaveBeenCalledWith(1, 'fixture-session')
  })

  test('propagates a failed revocation', async () => {
    const revokeAccessToken = jest.fn().mockRejectedValue(new Error('Revocation failed'))
    const sut = new DbLogout({ revokeAccessToken })

    await expect(sut.logout(1, 'fixture-session')).rejects.toThrow('Revocation failed')
  })
})
