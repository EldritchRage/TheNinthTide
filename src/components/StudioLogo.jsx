import React from "react";

export default function StudioLogo({ size = 40, showText = true, className = "" }) {
    return (
        <div className={`flex items-center gap-3 ${className}`}>
            <img
                src="/icons/icon-192.png"
                alt="Drowned God Studio kraken wax seal"
                width={size}
                height={size}
                className="shrink-0 rounded-[22%] border border-accent/60 object-cover"
            />
            {showText && (
                <div className="leading-none">
                    <div className="font-heading text-lg font-medium tracking-[0.15em] text-foreground">DROWNED GOD</div>
                    <div className="font-body text-[9px] tracking-[0.4em] text-accent/60 uppercase mt-1">Studio</div>
                </div>
            )}
        </div>
    );
}
