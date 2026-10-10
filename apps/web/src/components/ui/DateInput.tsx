import type { InputHTMLAttributes } from 'react'

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>

export const DateInput = ({ className, ...rest }: Props) => (
  <input
    className={`h-11 rounded-lg border border-border bg-surface px-3 text-foreground placeholder:text-dim disabled:opacity-50 ${className ?? ''}`}
    {...rest}
    type="date"
  />
)
