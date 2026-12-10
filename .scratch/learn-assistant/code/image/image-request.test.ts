import { MockImageModelV4 } from 'ai/test';
import { imagePromptProblems, renderImage } from './image-request.js';

const PNG_1PX = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

function mockModel() {
  const prompts: string[] = [];
  const model = new MockImageModelV4({
    doGenerate: async (options) => {
      prompts.push(String(options.prompt));
      return {
        images: [PNG_1PX],
        warnings: [],
        response: { timestamp: new Date(), modelId: 'mock', headers: {} },
      };
    },
  });
  return { model, prompts };
}

it('flags ids and emails in the prompt', () => {
  expect(imagePromptProblems('A friendly banner for a pricing table, flat style')).toEqual([]);
  expect(imagePromptProblems('Chart of payment 3f2b9c1e-1a2b-4c3d-8e9f-0a1b2c3d4e5f')).toHaveLength(1);
  expect(imagePromptProblems('Poster for SEED-P10 refund')).toHaveLength(1);
  expect(imagePromptProblems('Send to ops@merchant.vn please, blue tones')).toHaveLength(1);
});

it('refuses before calling the provider when the prompt leaks an id', async () => {
  const { model, prompts } = mockModel();
  const store = { put: async () => 'img_1' };
  await expect(
    renderImage({ model, store, request: { kind: 'image-request', purpose: 'x', prompt: 'Poster for SEED-P10 refund' } }),
  ).rejects.toThrow(/refused/);
  expect(prompts).toEqual([]);
});

it('stores the image and returns only an id', async () => {
  const { model, prompts } = mockModel();
  const saved: { bytes: number; mediaType: string }[] = [];
  const store = { put: async (b: Uint8Array, mediaType: string) => (saved.push({ bytes: b.length, mediaType }), 'img_1') };
  const result = await renderImage({
    model,
    store,
    request: { kind: 'image-request', purpose: 'pricing page header', prompt: 'A calm flat illustration of a payment terminal, blue tones' },
  });
  expect(result).toEqual({ imageId: 'img_1', revisedPrompt: undefined });
  expect(prompts).toHaveLength(1);
  expect(saved[0]?.mediaType).toBe('image/png');
  expect(saved[0]?.bytes).toBeGreaterThan(0);
});
