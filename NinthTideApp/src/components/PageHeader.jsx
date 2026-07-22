import React from "react";

export default function PageHeader({ title, subtitle, children, accent }) {
    return (
        <div className="mb-8 animate-fade-in">
            {accent && (
                <div className="flex items-center gap-2 mb-2">
                    <div className="w-8 h-px bg-accent/50" />
                    <span className="text-xs tracking-[0.25em] uppercase text-accent/70 font-body">{accent}</span>
                </div>
            )}
            <h1 className="font-heading text-3xl md:text-4xl font-medium tracking-tight text-foreground">
                {title}
            </h1>
            {subtitle && (
                <p className="mt-2 text-muted-foreground text-sm md:text-base max-w-2xl">{subtitle}</p>
            )}
            {children && <div className="mt-5">{children}</div>}
        </div>
    );
}