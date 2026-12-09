export class MetaAuthorizationExpiredError extends Error {
  constructor () {
    super('Meta authorization expired or was already used')
    this.name = 'MetaAuthorizationExpiredError'
  }
}
