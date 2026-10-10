/** @vitest-environment happy-dom */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vite-plus/test'
import { DateInput } from './DateInput'

afterEach(cleanup)

describe('DateInput', () => {
  it('renders a date control with the shared styling and forwards its props', () => {
    render(<DateInput name="day" required />)

    const input = document.querySelector('input') as HTMLInputElement
    expect(input.type).toBe('date')
    expect(input.name).toBe('day')
    expect(input.required).toBe(true)
    expect(input.className).toContain('rounded')
  })

  it('keeps the fixed date type even when a caller forces another one', () => {
    render(<DateInput {...({ type: 'text' } as { type: string })} name="day" />)

    expect((document.querySelector('input') as HTMLInputElement).type).toBe('date')
  })
})
