import React from "react";

export default function StudioLogo({ size = 40, showText = true, className = "" }) {
    return (
        <div className={`flex items-center gap-3 ${className}`}>
            <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg" className="shrink-0">
                <circle cx="24" cy="24" r="22" stroke="hsl(42 50% 54%)" strokeWidth="0.8" opacity="0.35" />
                <circle cx="24" cy="24" r="17.5" stroke="hsl(42 50% 54%)" strokeWidth="1.2" opacity="0.7" />
                <path
                    d="M24 13 C 20.5 19, 18.5 23, 18.5 27.5 C 18.5 31.5, 21 33.5, 24 33.5 C 27 33.5, 29.5 31.5, 29.5 27.5 C 29.5 23, 27.5 19, 24 13 Z"
                    fill="hsl(42 50% 54%)"
                    opacity="0.85"
                />
                <path
                    d="M24 19.5 C 22 22.5, 21 24.5, 21 26.5 C 21 28.5, 22.2 29.5, 24 29.5 C 25.8 29.5, 27 28.5, 27 26.5 C 27 24.5, 26 22.5, 24 19.5 Z"
                    fill="hsl(240 10% 3.9%)"
                    opacity="0.5"
                />
                <circle cx="24" cy="24" r="1.5" fill="hsl(42 50% 54%)" opacity="0.9" />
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