import { DbLoadTaboolaAccountInfo } from './db-load-taboola-account-info'

describe('DbLoadTaboolaAccountInfo', () => {
  test('reports connection status without returning the provider credential fields', async () => {
    const loadById = jest.fn().mockResolvedValue({ taboola_info: 'encrypted-fixture', taboola_access_token: 'encrypted-token' })
    const sut = new DbLoadTaboolaAccountInfo({ loadById })
    await expect(sut.loadInfo(123)).resolves.toEqual({ connected: true })
    expect(loadById).toHaveBeenCalledWith(123)
  })

  test('reports when no integration is configured', async () => {
    const sut = new DbLoadTaboolaAccountInfo({ loadById: jest.fn().mockResolvedValue(null) })
    await expect(sut.loadInfo(123)).resolves.toEqual({ connected: false })
  })
})
