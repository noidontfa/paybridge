import * as React from "react"
import { Input as InputPrimitive } from "@base-ui/react/input"
import { cn } from "@paybridge/ui/cn"

// Apart from the component, for markup written without React.
const inputClasses =
  "h-control w-full min-w-0 rounded-lg border border-input bg-background px-3 py-1 text-base transition-colors hover:border-foreground file:inline-flex file:h-6 file:border-0 file:bg-transparent file:text-sm file:font-medium file:text-foreground placeholder:text-muted-foreground disabled:pointer-events-none disabled:cursor-not-allowed disabled:bg-muted disabled:opacity-(--disabled-opacity) aria-invalid:border-destructive aria-invalid:ring-1 aria-invalid:ring-destructive md:text-sm"

function Input({ className, type, ...props }: React.ComponentProps<"input">) {
  return (
    <InputPrimitive
      type={type}
      data-slot="input"
      className={cn(inputClasses, className)}
      {...props}
    />
  )
}

export { Input, inputClasses }
