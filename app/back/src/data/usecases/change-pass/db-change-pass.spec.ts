import { DbChangePass } from './db-change-pass'

const makeSut = () => {
  const passwordHasher = {
    compare: jest.fn().mockResolvedValue(true),
    hash: jest.fn().mockResolvedValue('replacement_hash')
  }
  const accountRepository = {
    loadById: jest.fn().mockResolvedValue({ password: 'current_hash' }),
    changePassword: jest.fn().mockResolvedValue(true)
  }
  const sut = new DbChangePass(passwordHasher, accountRepository)
  return { sut, passwordHasher, accountRepository }
}

describe('DbChangePass', () => {
  test('verifies the current password before storing the replacement hash', async () => {
    const { sut, passwordHasher, accountRepository } = makeSut()

    await expect(sut.change(1, 'current_password', 'replacement_password')).resolves.toBe(true)
    expect(accountRepository.loadById).toHaveBeenCalledWith(1)
    expect(passwordHasher.compare).toHaveBeenCalledWith('current_password', 'current_hash')
    expect(passwordHasher.hash).toHaveBeenCalledWith('replacement_password')
    expect(accountRepository.changePassword).toHaveBeenCalledWith(1, 'current_hash', 'replacement_hash')
  })

  test('does not hash or store a replacement when the current password is wrong', async () => {
    const { sut, passwordHasher, accountRepository } = makeSut()
    passwordHasher.compare.mockResolvedValueOnce(false)

    await expect(sut.change(1, 'wrong_password', 'replacement_password')).resolves.toBe(false)
    expect(passwordHasher.hash).not.toHaveBeenCalled()
    expect(accountRepository.changePassword).not.toHaveBeenCalled()
  })

  test('does not report success when the stored password has already changed', async () => {
    const { sut, accountRepository } = makeSut()
    accountRepository.changePassword.mockResolvedValueOnce(false)

    await expect(sut.change(1, 'current_password', 'replacement_password')).resolves.toBe(false)
  })

  test('propagates a hashing error without updating the account', async () => {
    const { sut, passwordHasher, accountRepository } = makeSut()
    passwordHasher.hash.mockRejectedValueOnce(new Error('Hashing failed'))

    await expect(sut.change(1, 'current_password', 'replacement_password')).rejects.toThrow('Hashing failed')
    expect(accountRepository.changePassword).not.toHaveBeenCalled()
  })

  test('propagates a persistence error', async () => {
    const { sut, accountRepository } = makeSut()
    accountRepository.changePassword.mockRejectedValueOnce(new Error('Update failed'))

    await expect(sut.change(1, 'current_password', 'replacement_password')).rejects.toThrow('Update failed')
  })
})
