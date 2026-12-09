import { LoadTaboolaAccountInfoController } from './load-taboola-account-info-controller'

describe('LoadTaboolaAccountInfoController', () => {
  test.each([true, false])('returns the connection status for the authenticated account', async connected => {
    const loadInfo = jest.fn().mockResolvedValue({ connected })
    const controller = new LoadTaboolaAccountInfoController({ loadInfo })
    await expect(controller.handle({ body: { idUser: 7 } })).resolves.toEqual({ statusCode: 200, body: { connected } })
    expect(loadInfo).toHaveBeenCalledWith(7)
  })

  test('handles a failed lookup', async () => {
    const loadInfo = jest.fn().mockRejectedValue(new Error('Lookup failed'))
    const controller = new LoadTaboolaAccountInfoController({ loadInfo })
    expect((await controller.handle({ body: { idUser: 7 } })).statusCode).toBe(500)
  })
})
