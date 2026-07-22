import React from "react";
import StudioLogo from "./StudioLogo";

export default function AuthLayout({ icon: Icon, title, subtitle, footer, children }) {
    return (
        <div className="min-h-screen flex items-center justify-center bg-background px-4 py-8 relative overflow-hidden">
            <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[600px] h-[600px] bg-primary/5 rounded-full blur-[120px] pointer-events-none" />
            <div className="absolute bottom-0 right-0 w-[400px] h-[400px] bg-accent/5 rounded-full blur-[100px] pointer-events-none" />

            <div className="w-full max-w-md relative z-10">
                <div className="flex justify-center mb-8">
                    <StudioLogo size={48} />
                </div>

                <div className="text-center mb-8">
                    {Icon && (
                        <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-primary/10 border border-primary/20 mb-4">
                            <Icon className="w-5 h-5 text-primary" />
                        </div>
                    )}
                    <h1 className="font-heading text-3xl font-medium tracking-tight text-foreground">{title}</h1>
                    {subtitle && <p className="text-muted-foreground mt-2 text-sm">{subtitle}</p>}
                </div>

                <div className="bg-card/80 backdrop-blur-xl rounded-2xl border border-border p-8 shadow-2xl">
                    {children}
                </div>

                {footer && <p className="text-center text-sm text-muted-foreground mt-6">{footer}</p>}
            </div>
        </div>
    );
}