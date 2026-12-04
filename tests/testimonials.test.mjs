import assert from "node:assert/strict";
import test from "node:test";
import { parsePublishedTestimonials } from "../src/lib/testimonials.ts";

const valid = { id: "qa-synthetic", name: "QA fixture", location: "Test only", stars: 4, text: "Synthetic fixture, not a customer testimonial." };
test("empty and malformed public testimonial payloads produce no social proof", () => {
  for (const payload of [null, {}, { testimonials: null }, { testimonials: [] }, { testimonials: [null, {}, { ...valid, stars: -1 }, { ...valid, stars: 1000000 }, { ...valid, stars: 3.5 }, { ...valid, text: " " }, { ...valid, id: null }] }]) {
    assert.deepEqual(parsePublishedTestimonials(payload), []);
  }
});
test("valid API entries survive while malformed siblings are omitted", () => {
  assert.deepEqual(parsePublishedTestimonials({ testimonials: [null, valid, { ...valid, stars: "5" }] }), [valid]);
});

test("an unrated contribution does not become a five-star endorsement", () => {
  assert.deepEqual(parsePublishedTestimonials({ testimonials: [{ ...valid, stars: null }] }), [{ ...valid, stars: null }]);
});
