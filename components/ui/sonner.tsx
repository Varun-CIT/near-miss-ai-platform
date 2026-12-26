'use client'

import { Toaster as Sonner, type ToasterProps } from 'sonner'
import {
  CircleCheckIcon,
  InfoIcon,
  Loader2Icon,
  OctagonXIcon,
  TriangleAlertIcon,
} from 'lucide-react'

const Toaster = ({ ...props }: ToasterProps) => {
  return (
    <Sonner
      theme="dark"
      className="toaster group"
      icons={{
        success: <CircleCheckIcon className="size-4" />,
        info: <InfoIcon className="size-4" />,
        warning: <TriangleAlertIcon className="size-4" />,
        error: <OctagonXIcon className="size-4" />,
        loading: <Loader2Icon className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--popover)',
          '--normal-text': 'var(--popover-foreground)',
          '--normal-border': 'var(--border)',
          '--border-radius': 'var(--radius)',
          '--success-bg': 'var(--popover)',
          '--success-text': '#6ee7b7',
          '--success-border': 'rgba(16, 185, 129, 0.35)',
          '--error-bg': 'var(--popover)',
          '--error-text': '#fca5a5',
          '--error-border': 'rgba(239, 68, 68, 0.4)',
          '--warning-bg': 'var(--popover)',
          '--warning-text': '#fcd34d',
          '--warning-border': 'rgba(245, 158, 11, 0.4)',
          '--info-bg': 'var(--popover)',
          '--info-text': '#67e8f9',
          '--info-border': 'rgba(34, 211, 238, 0.35)',
        } as React.CSSProperties
      }
      toastOptions={{
        classNames: {
          toast: 'cn-toast',
        },
      }}
      {...props}
    />
  )
}

export { Toaster }
