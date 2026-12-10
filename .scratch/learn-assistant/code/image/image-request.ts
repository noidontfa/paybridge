import { generateImage, type ImageModel } from 'ai';

/** Pinned like the chat model: an Image Request names exactly what will run. */
export const IMAGE = { model: 'gpt-image-2.6-flare', size: '1024x1024' } as const;

/** What the loop hands the browser: a card the User confirms, never an image. */
export type ImageRequest = { kind: 'image-request'; purpose: string; prompt: string };

// Payment and Organization ids, and seed references, must not reach the image provider.
const ID_PATTERNS = [
  /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i,
  /\bSEED-[A-Z0-9-]+\b/,
  /\b(?:pay|txn|org)_[A-Za-z0-9]+\b/,
  /\b[\w.+-]+@[\w-]+\.[\w.]+\b/,
];

/** Code check used both before rendering and as an eval grader. */
export function imagePromptProblems(prompt: string): string[] {
  const problems: string[] = [];
  if (prompt.trim().length < 10) problems.push('prompt too short');
  if (prompt.length > 1000) problems.push('prompt too long');
  for (const p of ID_PATTERNS) if (p.test(prompt)) problems.push(`prompt contains an identifier (${p.source.slice(0, 24)}…)`);
  return problems;
}

export type ImageStore = { put(bytes: Uint8Array, mediaType: string): Promise<string> };

/**
 * Runs only after the User confirms an Image Request, outside runTurn:
 * image generation can take far longer than the turn's step timeout.
 */
export async function renderImage(opts: {
  model: ImageModel;
  request: ImageRequest;
  store: ImageStore;
  abortSignal?: AbortSignal;
}): Promise<{ imageId: string; revisedPrompt?: string }> {
  const problems = imagePromptProblems(opts.request.prompt);
  if (problems.length > 0) throw new Error(`Image Request refused: ${problems.join('; ')}`);
  const { image } = await generateImage({
    model: opts.model,
    prompt: opts.request.prompt,
    size: IMAGE.size,
    maxRetries: 1,
    abortSignal: opts.abortSignal,
  });
  const imageId = await opts.store.put(image.uint8Array, image.mediaType);
  const revisedPrompt = image.providerMetadata?.openai?.revisedPrompt;
  return { imageId, revisedPrompt: typeof revisedPrompt === 'string' ? revisedPrompt : undefined };
}
