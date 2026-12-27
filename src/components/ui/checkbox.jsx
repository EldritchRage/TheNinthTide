import { forwardRef } from "react";
import * as CheckboxPrimitive from "@radix-ui/react-checkbox";
import { Check } from "lucide-react";
import { cn } from "@/lib/utils";

export const Checkbox = forwardRef(function Checkbox({ className, ...props }, ref) {
    return (
        <CheckboxPrimitive.Root ref={ref} className={cn("h-4 w-4 rounded border border-primary data-[state=checked]:bg-primary data-[state=checked]:text-primary-foreground", className)} {...props}>
            <CheckboxPrimitive.Indicator><Check className="h-3.5 w-3.5" /></CheckboxPrimitive.Indicator>
        </CheckboxPrimitive.Root>
    );
});
