'use client'

import { CircleHelp } from 'lucide-react'
import { useT } from 'next-i18next/client'
import { type MouseEvent, type ReactNode, useState } from 'react'

import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** A "?" next to a title; the explanation shows on hover, focus, or tap. */
export function HelpTip({ children }: { children: ReactNode }) {
  const { t } = useT('admin')
  const [open, setOpen] = useState(false)

  // Inside a <label>, a tap must not toggle or focus the labelled control.
  const toggle = (event: MouseEvent) => {
    event.preventDefault()
    event.stopPropagation()
    setOpen((value) => !value)
  }

  return (
    <Tooltip open={open} onOpenChange={setOpen}>
      <TooltipTrigger asChild>
        <button
          type="button"
          onClick={toggle}
          aria-label={t('common.help')}
          className="inline-flex size-4 shrink-0 items-center justify-center rounded-full text-muted-foreground/70 transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
        >
          <CircleHelp className="size-3.5" aria-hidden />
        </button>
      </TooltipTrigger>
      <TooltipContent
        side="top"
        className="max-w-xs text-xs leading-relaxed font-normal text-pretty [&_code]:rounded [&_code]:bg-current/15 [&_code]:px-1 [&_code]:text-inherit"
      >
        {children}
      </TooltipContent>
    </Tooltip>
  )
}
