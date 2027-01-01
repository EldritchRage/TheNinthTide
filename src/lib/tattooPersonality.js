// Shared tattoo-personality options for the client profile form (Profile.jsx)
// and the artist's client view (AdminClients.jsx). Stored on the client's
// clientProfiles document: tattoo_styles / coverage_goals are arrays of the
// values below, open_to_flash / tattoo_meaning are single values, and
// tattoo_styles_other / favorite_placements / avoid_placements are free text.
export const tattooStyleOptions = [
    { value: "black_and_grey", label: "Black & grey" },
    { value: "color", label: "Color" },
    { value: "neotraditional", label: "Neotraditional" },
    { value: "traditional", label: "Traditional" },
    { value: "fine_line", label: "Fine line" },
    { value: "realism", label: "Realism" },
    { value: "anime", label: "Anime" },
    { value: "dark_horror", label: "Dark / horror" },
    { value: "lettering", label: "Lettering" },
    { value: "geometric", label: "Geometric" },
    { value: "illustrative", label: "Illustrative" },
];

export const coverageGoalOptions = [
    { value: "small_pieces", label: "Small pieces" },
    { value: "patchwork", label: "Patchwork" },
    { value: "large_pieces", label: "Large pieces" },
    { value: "sleeve", label: "Sleeve" },
    { value: "back_piece", label: "Back piece" },
    { value: "full_coverage", label: "Full coverage / bodysuit" },
];

export const flashOptions = [
    { value: "yes", label: "Yes, surprise me" },
    { value: "maybe", label: "Maybe, show me first" },
    { value: "no", label: "No, planned pieces only" },
];

export const meaningOptions = [
    { value: "must_have_meaning", label: "Must have meaning" },
    { value: "sometimes", label: "Sometimes" },
    { value: "just_looks_cool", label: "Just looks cool" },
];

export const labelFor = (options, value) => options.find((option) => option.value === value)?.label || value || "";

export const labelsFor = (options, values) =>
    (Array.isArray(values) ? values : []).map((value) => labelFor(options, value)).filter(Boolean);

export function hasTattooPersonality(profile = {}) {
    return Boolean(
        labelsFor(tattooStyleOptions, profile.tattoo_styles).length ||
        String(profile.tattoo_styles_other || "").trim() ||
        labelsFor(coverageGoalOptions, profile.coverage_goals).length ||
        profile.open_to_flash ||
        profile.tattoo_meaning ||
        String(profile.favorite_placements || "").trim() ||
        String(profile.avoid_placements || "").trim()
    );
}
