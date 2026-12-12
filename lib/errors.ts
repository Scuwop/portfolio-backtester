export class BacktestError extends Error {
  readonly status: number

  constructor(message: string, status = 400) {
    super(message)
    this.name = "BacktestError"
    this.status = status
  }
}
