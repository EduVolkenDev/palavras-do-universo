export type PublishedTestimonial = {
  id: string;
  name: string;
  location: string;
  stars: number | null;
  text: string;
};

// Validate the public payload before rendering. Publication and consent do not
// establish authorship; provenance still requires a separate moderation review.
export function isPublishedTestimonial(value: unknown): value is PublishedTestimonial {
  if (!value || typeof value !== "object") return false;
  const item = value as Record<string, unknown>;
  return ["id", "name", "text"].every((key) => typeof item[key] === "string" && item[key].trim().length > 0)
    && typeof item.location === "string"
    && (item.stars === null || (typeof item.stars === "number"
      && Number.isInteger(item.stars) && item.stars >= 1 && item.stars <= 5));
}

export function parsePublishedTestimonials(payload: unknown): PublishedTestimonial[] {
  if (!payload || typeof payload !== "object" || !("testimonials" in payload)) return [];
  return Array.isArray(payload.testimonials) ? payload.testimonials.filter(isPublishedTestimonial) : [];
}
