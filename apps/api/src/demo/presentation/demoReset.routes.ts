import { Hono } from 'hono'
import type { DemoResetGate, DemoResetRefusalDto, DemoStatusDto } from '../application'

/** The sentence a visitor reads when the button has to wait. */
const REFUSAL_MESSAGE = 'La démo vient d’être réinitialisée.'

/**
 * The panel's button. It answers with the same status body the panel already
 * reads, computed after the Reset, so the new age shows immediately; a press
 * inside the button's interval answers `409` with the instants it needs.
 *
 * It is mounted inside the demo surface, so it exists only in demo mode and its
 * gate — one `404` for the whole mount, never a branch in this handler.
 */
export const createDemoResetRoutes = (
  gate: DemoResetGate,
  status: (lastResetAt: Date | null) => Promise<DemoStatusDto>
) =>
  new Hono<{ Variables: { userId: string; userName: string } }>().post('/reset', async c => {
    const press = await gate.press()
    if (!press.pressed) {
      const refusal: DemoResetRefusalDto = {
        statusCode: 409,
        code: 'DEMO_RESET_TOO_EARLY',
        message: REFUSAL_MESSAGE,
        lastResetAt: press.lastResetAt.toISOString(),
        retryAt: press.retryAt.toISOString()
      }
      return c.json(refusal, 409)
    }
    return c.json(await status(gate.lastResetAt()))
  })
