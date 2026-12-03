export type DomainError = Error & {
  code: string
  statusCode: number
}

export const domainError = (code: string, message: string, statusCode: number): DomainError => {
  // `new Error` gives an Error; the domain needs the three fields set just below, so the
  // assertion names the type this function finishes building.
  const error = new Error(message) as DomainError
  error.name = code
  error.code = code
  error.statusCode = statusCode
  return error
}
