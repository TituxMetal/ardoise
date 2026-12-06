/**
 * The answer to a press that arrives before the button's interval has elapsed.
 * It carries the instant of the last Reset and the instant the button frees up, so
 * the panel can say when to retry instead of leaving a dead button. `409` rather
 * than `429`: the request is refused because of the state of the demo, not because
 * a quota of requests was spent, and `409` is a status the error filter already
 * speaks.
 */
export type DemoResetRefusalDto = {
  statusCode: 409
  code: 'DEMO_RESET_TOO_EARLY'
  /** The sentence a visitor reads. */
  message: string
  lastResetAt: string
  retryAt: string
}
