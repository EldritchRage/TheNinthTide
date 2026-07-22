import React, { useState, useEffect, useCallback } from "react";
import { base44 } from "@/api/base44Client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Loader2, Trash2, Plus, Calendar, X } from "lucide-react";
import PageHeader from "@/components/PageHeader";
import EmptyState from "@/components/EmptyState";
import GalleryGrid from "@/components/GalleryGrid";
import ImageUploader from "@/components/ImageUploader";

const tabs = [
    { id: "current", label: "Current Tattoos" },
    { id: "references", label: "References" },
    { id: "drowned-god", label: "Drowned God Tattoos" },
];

export default function Galleries() {
    const [activeTab, setActiveTab] = useState("current");
    const [currentTattoos, setCurrentTattoos] = useState([]);
    const [references, setReferences] = useState([]);
    const [drownedGod, setDrownedGod] = useState([]);
    const [loading, setLoading] = useState(true);
    const [captionModal, setCaptionModal] = useState(null);

    const fetchAll = useCallback(async () => {
        setLoading(true);
        try {
            const [ct, ref, dg] = await Promise.all([
                base44.entities.CurrentTattooImage.list("-created_date", 50).catch(() => []),
                base44.entities.ReferenceImage.list("-created_date", 50).catch(() => []),
                base44.entities.DrownedGodTattoo.list("-created_date", 50).catch(() => []),
            ]);
            setCurrentTattoos(ct || []);
            setReferences(ref || []);
            setDrownedGod(dg || []);
        } catch (err) {
            // silent
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        fetchAll();
    }, [fetchAll]);

    const handleUploadCurrent = async (url) => {
        await base44.entities.CurrentTattooImage.create({ image_url: url });
        fetchAll();
    };

    const handleUploadReference = async (url) => {
        await base44.entities.ReferenceImage.create({ image_url: url });
        fetchAll();
    };

    const handleDeleteCurrent = async (img) => {
        await base44.entities.CurrentTattooImage.delete(img.id);
        fetchAll();
    };

    const handleDeleteReference = async (img) => {
        await base44.entities.ReferenceImage.delete(img.id);
        fetchAll();
    };

    const handleSaveCaption = async () => {
        if (!captionModal) return;
        const { image, caption, entityType } = captionModal;
        await base44.entities[entityType].update(image.id, { caption });
        setCaptionModal(null);
        fetchAll();
    };

    const openCaptionModal = (image, entityType) => {
        setCaptionModal({ image, caption: image.caption || "", entityType });
    };

    return (
        <div className="p-6 md:p-10 max-w-7xl mx-auto">
            <PageHeader
                accent="Gallery"
                title="Client Galleries"
                subtitle="Manage your tattoo collection, references, and studio records."
            />

            <div className="flex gap-1 mb-8 border-b border-border overflow-x-auto scrollbar-thin">
                {tabs.map((tab) => (
                    <button
                        key={tab.id}
                        onClick={() => setActiveTab(tab.id)}
                        className={`px-5 py-3 text-sm font-medium whitespace-nowrap transition-all relative ${activeTab === tab.id
                                ? "text-foreground"
                                : "text-muted-foreground hover:text-foreground"
                            }`}
                    >
                        {tab.label}
                        {activeTab === tab.id && (
                            <span className="absolute bottom-0 left-0 right-0 h-0.5 bg-accent" />
                        )}
                    </button>
                ))}
            </div>

            {loading ? (
                <div className="flex items-center justify-center h-64">
                    <div className="w-8 h-8 border-2 border-accent/20 border-t-accent rounded-full animate-spin" />
                </div>
            ) : (
                <>
                    {activeTab === "current" && (
                        <div className="animate-fade-in">
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                <ImageUploader onUpload={handleUploadCurrent} label="Upload Tattoo" variant="grid" />
                                <GalleryGrid
                                    images={currentTattoos}
                                    onDelete={handleDeleteCurrent}
                                    emptyComponent={
                                        <div className="col-span-2 md:col-span-3 lg:col-span-4">
                                            <EmptyState
                                                icon={Plus}
                                                title="No tattoos uploaded yet"
                                                description="Upload photos of tattoos you've received from any artist to build your personal collection."
                                            />
                                        </div>
                                    }
                                />
                            </div>
                            <CaptionHelper images={currentTattoos} onEdit={(img) => openCaptionModal(img, "CurrentTattooImage")} />
                        </div>
                    )}

                    {activeTab === "references" && (
                        <div className="animate-fade-in">
                            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
                                <ImageUploader onUpload={handleUploadReference} label="Upload Reference" variant="grid" />
                                <GalleryGrid
                                    images={references}
                                    onDelete={handleDeleteReference}
                                    emptyComponent={
                                        <div className="col-span-2 md:col-span-3 lg:col-span-4">
                                            <EmptyState
                                                icon={Plus}
                                                title="No references yet"
                                                description="Upload inspiration images to share with your artist — your personal Pinterest board."
                                            />
                                        </div>
                                    }
                                />
                            </div>
                            <CaptionHelper images={references} onEdit={(img) => openCaptionModal(img, "ReferenceImage")} />
                        </div>
                    )}

                    {activeTab === "drowned-god" && (
                        <div className="animate-fade-in">
                            {drownedGod.length > 0 ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                                    {drownedGod.map((tattoo) => (
                                        <DrownedGodCard key={tattoo.id} tattoo={tattoo} />
                                    ))}
                                </div>
                            ) : (
                                <EmptyState
                                    icon={Calendar}
                                    title="No studio tattoos yet"
                                    description="Tattoos completed at Drowned God Studio will appear here as permanent records, including healed photos and completion dates."
                                />
                            )}
                        </div>
                    )}
                </>
            )}

            {captionModal && (
                <div
                    className="fixed inset-0 z-[100] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in"
                    onClick={() => setCaptionModal(null)}
                >
                    <div
                        className="bg-card border border-border rounded-xl p-6 max-w-md w-full"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="flex items-center justify-between mb-4">
                            <h3 className="font-heading text-lg">Edit Caption</h3>
                            <button onClick={() => setCaptionModal(null)} className="text-muted-foreground hover:text-foreground">
                                <X className="w-5 h-5" />
                            </button>
                        </div>
                        <img
                            src={captionModal.image.image_url}
                            alt=""
                            className="w-full h-48 object-cover rounded-lg mb-4 border border-border"
                        />
                        <Textarea
                            value={captionModal.caption}
                            onChange={(e) => setCaptionModal({ ...captionModal, caption: e.target.value })}
                            placeholder="Add a caption..."
                            className="mb-4"
                        />
                        <div className="flex justify-end gap-2">
                            <Button variant="ghost" onClick={() => setCaptionModal(null)}>Cancel</Button>
                            <Button onClick={handleSaveCaption}>Save Caption</Button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}

function CaptionHelper({ images, onEdit }) {
    if (!images || images.length === 0) return null;
    return (
        <div className="mt-6 flex flex-wrap gap-2">
            {images.slice(0, 6).map((img) => (
                <button
                    key={img.id}
                    onClick={() => onEdit(img)}
                    className="px-3 py-1.5 rounded-lg border border-border text-xs text-muted-foreground hover:text-foreground hover:border-muted-foreground/30 transition-all"
                >
                    {img.caption ? `✓ ${img.caption.slice(0, 20)}${img.caption.length > 20 ? "..." : ""}` : "+ Add caption"}
                </button>
            ))}
        </div>
    );
}

function DrownedGodCard({ tattoo }) {
    const [showHealed, setShowHealed] = useState(false);
    const img = showHealed && tattoo.healed_image_url ? tattoo.healed_image_url : tattoo.finished_image_url;

    return (
        <div className="bg-card border border-border rounded-xl overflow-hidden group">
            <div className="aspect-square relative overflow-hidden bg-muted">
                <img
                    src={img}
                    alt={tattoo.notes || ""}
                    loading="lazy"
                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                {tattoo.healed_image_url && (
                    <button
                        onClick={() => setShowHealed(!showHealed)}
                        className="absolute bottom-2 right-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur-sm text-white text-xs font-medium hover:bg-black/80 transition-colors"
                    >
                        {showHealed ? "Show Fresh" : "Show Healed"}
                    </button>
                )}
            </div>
            <div className="p-4">
                {tattoo.completion_date && (
                    <div className="flex items-center gap-1.5 text-xs text-accent mb-2">
                        <Calendar className="w-3 h-3" />
                        {new Date(tattoo.completion_date).toLocaleDateString("en-US", { month: "long", day: "numeric", year: "numeric" })}
                    </div>
                )}
                {tattoo.notes && <p className="text-sm text-muted-foreground line-clamp-2">{tattoo.notes}</p>}
                {tattoo.client_name && <p className="text-xs text-muted-foreground/50 mt-2">Client: {tattoo.client_name}</p>}
            </div>
        </div>
    );
}