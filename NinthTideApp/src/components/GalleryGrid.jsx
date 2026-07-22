import React, { useState } from "react";
import { X, Trash2, ZoomIn } from "lucide-react";

export default function GalleryGrid({ images, onDelete, emptyComponent, imageUrlKey = "image_url" }) {
    const [lightbox, setLightbox] = useState(null);

    if (!images || images.length === 0) {
        return emptyComponent;
    }

    return (
        <>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                {images.map((img) => {
                    const url = img[imageUrlKey];
                    return (
                        <div
                            key={img.id}
                            className="group relative aspect-square rounded-lg overflow-hidden bg-muted border border-border animate-fade-in"
                        >
                            <img
                                src={url}
                                alt={img.caption || ""}
                                loading="lazy"
                                className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                            />
                            <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-0 group-hover:opacity-100 transition-opacity duration-300">
                                {img.caption && (
                                    <div className="absolute bottom-0 left-0 right-0 p-3">
                                        <p className="text-xs text-white/90 line-clamp-2">{img.caption}</p>
                                    </div>
                                )}
                                <div className="absolute top-2 right-2 flex gap-1.5">
                                    <button
                                        onClick={() => setLightbox({ ...img, url })}
                                        className="p-2 rounded-full bg-black/50 backdrop-blur-sm text-white hover:bg-black/70 transition-colors"
                                    >
                                        <ZoomIn className="w-4 h-4" />
                                    </button>
                                    {onDelete && (
                                        <button
                                            onClick={() => onDelete(img)}
                                            className="p-2 rounded-full bg-black/50 backdrop-blur-sm text-white hover:bg-destructive transition-colors"
                                        >
                                            <Trash2 className="w-4 h-4" />
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    );
                })}
            </div>

            {lightbox && (
                <div
                    className="fixed inset-0 z-[100] bg-black/95 flex items-center justify-center p-4 animate-fade-in"
                    onClick={() => setLightbox(null)}
                >
                    <button
                        className="absolute top-4 right-4 p-2 text-white/60 hover:text-white transition-colors"
                        onClick={() => setLightbox(null)}
                    >
                        <X className="w-7 h-7" />
                    </button>
                    <img
                        src={lightbox.url}
                        alt={lightbox.caption || ""}
                        className="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl"
                        onClick={(e) => e.stopPropagation()}
                    />
                    {lightbox.caption && (
                        <p className="absolute bottom-8 left-0 right-0 text-center text-white/70 text-sm px-4">
                            {lightbox.caption}
                        </p>
                    )}
                </div>
            )}
        </>
    );
}