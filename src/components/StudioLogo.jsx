import React from "react";

export default function StudioLogo({ size = 40, showText = true, className = "" }) {
    return (
        <div className={`flex items-center gap-3 ${className}`}>
            <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0" role="img" aria-label="Drowned God Studio trident">
                <circle cx="24" cy="24" r="22" stroke="hsl(42 50% 54%)" strokeWidth="0.8" opacity="0.35" />
                <circle cx="24" cy="24" r="17.5" stroke="hsl(42 50% 54%)" strokeWidth="1.2" opacity="0.7" />
                <path
                    d="M24 7 L19.5 17 L23 15.5 V39 H25 V15.5 L28.5 17 Z"
                    fill="hsl(42 50% 54%)"
                    opacity="0.95"
                />
                <path
                    d="M14 18 V25 C14 30 18 32 24 32 C30 32 34 30 34 25 V18"
                    stroke="hsl(42 50% 54%)"
                    strokeWidth="2"
                    strokeLinecap="round"
                    opacity="0.95"
                />
                <path d="M14 12 L10 22 L14 19 L18 22 Z M34 12 L30 22 L34 19 L38 22 Z" fill="hsl(42 50% 54%)" opacity="0.95" />
            </svg>
            {showText && (
                <div className="leading-none">
                    <div className="font-heading text-lg font-medium tracking-[0.15em] text-foreground">DROWNED GOD</div>
                    <div className="font-body text-[9px] tracking-[0.4em] text-accent/60 uppercase mt-1">Studio</div>
                </div>
            )}
        </div>
    );
}
