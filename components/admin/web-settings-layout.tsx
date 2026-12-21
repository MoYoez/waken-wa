import type { ReactNode } from 'react'

import { HelpTip } from '@/components/admin/help-tip'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type WebSettingsSectionProps = {
  title: string
  description: ReactNode
  children: ReactNode
  className?: string
  bodyClassName?: string
}

type WebSettingsRowsProps = {
  children: ReactNode
  className?: string
}

type WebSettingsRowProps = {
  title: ReactNode
  description?: ReactNode
  action?: ReactNode
  htmlFor?: string
  className?: string
  contentClassName?: string
  titleClassName?: string
  actionClassName?: string
}

type WebSettingsInsetProps = {
  children: ReactNode
  className?: string
}

export function WebSettingsSection({
  title,
  description,
  children,
  className,
  bodyClassName,
}: WebSettingsSectionProps) {
  return (
    <section className={cn('space-y-4 sm:space-y-5', className)}>
      <div className="flex items-center gap-1.5">
        <h3 className="text-sm font-semibold tracking-wide text-foreground">{title}</h3>
        <HelpTip>{description}</HelpTip>
      </div>
      <div
        className={cn(
          'space-y-4',
          bodyClassName,
        )}
      >
        {children}
      </div>
    </section>
  )
}

export function WebSettingsRows({ children, className }: WebSettingsRowsProps) {
  return (
    <div
      className={cn(
        'surface-group surface-rows overflow-hidden',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function WebSettingsRow({
  title,
  description,
  action,
  htmlFor,
  className,
  contentClassName,
  titleClassName,
  actionClassName,
}: WebSettingsRowProps) {
  return (
    <div className={cn('flex items-center justify-between gap-3 px-4 py-3', className)}>
      <div className={cn('flex min-w-0 items-center gap-1.5', contentClassName)}>
        {htmlFor ? (
          <Label
            htmlFor={htmlFor}
            className={cn('font-normal cursor-pointer leading-5', titleClassName)}
          >
            {title}
          </Label>
        ) : (
          <div className={cn('text-sm font-medium leading-5 text-foreground', titleClassName)}>
            {title}
          </div>
        )}
        {description ? <HelpTip>{description}</HelpTip> : null}
      </div>
      {action ? <div className={cn('shrink-0', actionClassName)}>{action}</div> : null}
    </div>
  )
}

export function WebSettingsInset({ children, className }: WebSettingsInsetProps) {
  return (
    <div className={cn('space-y-4 surface-group p-4', className)}>
      {children}
    </div>
  )
}
