import * as React from "react"

import { cn } from "@/lib/utils"

const Textarea = React.forwardRef<
  HTMLTextAreaElement,
  React.ComponentProps<"textarea">
>(({ className, onInput, ...props }, ref) => {
  const innerRef = React.useRef<HTMLTextAreaElement>(null)

  const handleRef = React.useCallback(
    (node: HTMLTextAreaElement | null) => {
      (innerRef as React.MutableRefObject<HTMLTextAreaElement | null>).current = node
      if (typeof ref === "function") ref(node)
      else if (ref) (ref as React.MutableRefObject<HTMLTextAreaElement | null>).current = node
    },
    [ref]
  )

  const autoResize = React.useCallback(
    (e: React.FormEvent<HTMLTextAreaElement>) => {
      const el = e.currentTarget
      el.style.height = "auto"
      el.style.height = el.scrollHeight + "px"
      onInput?.(e)
    },
    [onInput]
  )

  React.useEffect(() => {
    const el = innerRef.current
    if (el && el.value) {
      el.style.height = "auto"
      el.style.height = el.scrollHeight + "px"
    }
  }, [props.value])

  return (
    <textarea
      className={cn(
        "flex min-h-[60px] w-full rounded-md border border-input bg-background px-3 py-2 text-base ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50 md:text-sm overflow-hidden resize-none",
        className
      )}
      ref={handleRef}
      onInput={autoResize}
      {...props}
    />
  )
})
Textarea.displayName = "Textarea"

export { Textarea }
