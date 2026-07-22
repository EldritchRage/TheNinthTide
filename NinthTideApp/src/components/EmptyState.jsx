import React from "react";

export default function EmptyState({ icon: Icon, title, description, action }) {
    return (
        <div className="flex flex-col items-center justify-center py-16 text-center animate-fade-in">
            {Icon && (
                <div className="mb-5 p-5 rounded-full bg-muted/50 border border-border">
                    <Icon className="w-8 h-8 text-muted-foreground" />
                </div>
            )}
            <h3 className="font-heading text-xl text-foreground">{title}</h3>
            {description && (
                <p className="mt-2 text-sm text-muted-foreground max-w-sm leading-relaxed">
                    {description}
                </p>
            )}
            {action && <div className="mt-6">{action}</div>}
        </div>
    );
}