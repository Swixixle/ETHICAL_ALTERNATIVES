// The text tower runs only at build time. The browser compares two views
// against its fixed vocabulary. Similarity is not an ownership or probability score.
export const embeddingSize = 512;
export const imageSize = 224;
export const modelBase = '/vision/clip-v1/';

// Channel-first RGB. Constants from the pinned CLIP preprocessor config.
export function imageTensor(rgba) {
  const n = imageSize * imageSize;
  if (rgba?.length !== 4 * n) throw new Error('Expected a 224px square');
  const tensor = new Float32Array(3 * n);
  for (let i = 0; i < n; i++) {
    tensor[i] = (rgba[i * 4] / 255 - 0.48145466) / 0.26862954;
    tensor[i + n] = (rgba[i * 4 + 1] / 255 - 0.4578275) / 0.26130258;
    tensor[i + n * 2] = (rgba[i * 4 + 2] / 255 - 0.40821073) / 0.27577711;
  }
  return tensor;
}

export function unit(values) {
  const length = Math.hypot(...values);
  if (values.length !== embeddingSize || !Number.isFinite(length) || !length) {
    throw new Error('Invalid CLIP embedding');
  }
  return Float32Array.from(values, x => x / length);
}

function rank(image, vectors, labels) {
  const query = unit(image);
  let top = -Infinity, next = -Infinity, negative = -Infinity, brand;
  for (let i = 0; i < labels.length; i++) {
    let score = 0;
    for (let j = 0, k = i * embeddingSize; j < embeddingSize; j++) {
      score += query[j] * vectors[k + j];
    }
    if (!labels[i]) negative = Math.max(negative, score);
    else if (score > top) {
      next = top;
      top = score;
      brand = labels[i];
    } else next = Math.max(next, score);
  }
  return {brand, score: top, margin: top - next, background: top - negative};
}

// Abstain when the crop contains competing brands, or resembles generic
// packaging as much as the selected brand. These are conservative heuristics.
export function semanticMatch(images, vectors, labels) {
  if (images.length !== 2 || vectors.length !== labels.length * embeddingSize ||
      !labels.includes(null) || labels.filter(Boolean).length < 2 || !vectors.every(Number.isFinite)) {
    throw new Error('Invalid CLIP index');
  }
  const [a, b] = images.map(image => rank(image, vectors, labels));
  if (a.brand !== b.brand || Math.min(a.score, b.score) < .23 ||
      Math.min(a.margin, b.margin) < .012 || (a.margin + b.margin) / 2 < .025 ||
      Math.min(a.background, b.background) < .018) return [];
  return [{
    brand: a.brand,
    method: 'semantic',
    evidence: 'Two views resemble this brand’s logo or packaging. Check the product to confirm.',
    score: (a.score + b.score) / 2
  }];
}

// Classify the selected product independently. An ambiguous product category
// must never cause a brand or parent company to be inferred.
export function semanticItem(images,vectors,labels) {
  if (images.length !== 2 || vectors.length !== labels.length * embeddingSize ||
      !labels.includes(null) || labels.filter(Boolean).length < 2 || !vectors.every(Number.isFinite)) return '';
  const [a,b]=images.map(img=>rank(img,vectors,labels));
  if (a.brand!==b.brand || Math.min(a.score,b.score)<.215 ||
      Math.min(a.background,b.background)<.012 || (a.margin+b.margin)/2<.012) return '';
  return a.brand;
}
