import React, { useState, useRef } from "react";
import { Upload, Loader2 } from "lucide-react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";

export default function ImageUploader({ onUpload, label = "Upload Image", variant = "default", className = "" }) {
    const [uploading, setUploading] = useState(false);
    const [error, setError] = useState("");
    const fileInputRef = useRef(null);

    const handleFile = async (file) => {
        if (!file) return;
        setUploading(true);
        setError("");
        try {
            const result = await base44.integrations.Core.UploadFile({ file });
            onUpload(result.file_url);
        } catch (err) {
            setError("Failed to upload image. Please try again.");
        } finally {
            setUploading(false);
            if (fileInputRef.current) fileInputRef.current.value = "";
        }
    };

    const isGrid = variant === "grid";

    return (
        <div className={className}>
            <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleFile(e.target.files?.[0])}
            />
            {isGrid ? (
                <button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    className="group relative aspect-square w-full rounded-lg border border-dashed border-border hover:border-accent/50 bg-muted/30 hover:bg-muted/50 transition-all duration-300 flex flex-col items-center justify-center"
                >
                    {uploading ? (
                        <Loader2 className="w-6 h-6 text-accent animate-spin" />
                    ) : (
                        <>
                            <div className="p-3 rounded-full bg-muted border border-border group-hover:border-accent/30 transition-colors">
                                <Upload className="w-5 h-5 text-muted-foreground group-hover:text-accent transition-colors" />
                            </div>
                            <span className="mt-3 text-sm text-muted-foreground group-hover:text-foreground transition-colors">
                                {label}
                            </span>
                        </>
                    )}
                </button>
            ) : (
                <Button
                    onClick={() => fileInputRef.current?.click()}
                    disabled={uploading}
                    variant="outline"
                >
                    {uploading ? (
                        <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Uploading...
                        </>
                    ) : (
                        <>
                            <Upload className="w-4 h-4 mr-2" />
                            {label}
                        </>
                    )}
                </Button>
            )}
            {error && <p className="text-destructive text-sm mt-2">{error}</p>}
        </div>
    );
}