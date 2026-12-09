import { DbLoadAccountByToken } from './db-load-account-by-token'

describe('DbLoadAccountByToken', () => {
  test('passes the opaque token and required role to the authoritative session store', async () => {
    const account = { id: 1 }
    const loadByToken = jest.fn().mockResolvedValue(account)
    const sut = new DbLoadAccountByToken({ loadByToken })
    await expect(sut.load('fixture-session', 'admin')).resolves.toBe(account)
    expect(loadByToken).toHaveBeenCalledWith('fixture-session', 'admin')
  })

  test('rejects a session absent from the store', async () => {
    const sut = new DbLoadAccountByToken({ loadByToken: jest.fn().mockResolvedValue(null) })
    await expect(sut.load('expired-session')).resolves.toBeNull()
  })
})
