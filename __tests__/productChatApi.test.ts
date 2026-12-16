// Request shaping for the guided product chat, with the HTTP client mocked.
const mockPost = jest.fn();
const mockPostMultipart = jest.fn();
jest.mock('../src/api/client', () => ({
  http: { get: jest.fn(), post: (...a: unknown[]) => mockPost(...a), delete: jest.fn() },
  postMultipart: (...a: unknown[]) => mockPostMultipart(...a),
  unwrapEnvelope: (p: unknown) =>
    p && typeof p === 'object' && 'data' in (p as object) ? (p as { data: unknown }).data : p,
}));
jest.mock('../src/api/catalog', () => ({ uploadImage: jest.fn() }));

import { sendProductChatMessage, transcribeProductChat } from '../src/api/catalogManagement';

// Jest runs on Node's FormData, which stringifies a file object. React Native's keeps
// { uri, name, type }; this stand-in records the parts exactly as RN would receive them.
class RecordingFormData {
  parts: Array<[string, unknown]> = [];
  append(name: string, value: unknown) { this.parts.push([name, value]); }
}
const realFormData = global.FormData;
beforeEach(() => {
  mockPost.mockReset(); mockPostMultipart.mockReset();
  (global as unknown as { FormData: unknown }).FormData = RecordingFormData;
});
afterAll(() => { (global as unknown as { FormData: unknown }).FormData = realFormData; });

test('a chip tap is sent as an action alongside its label', async () => {
  mockPost.mockResolvedValue({ data: { success: true, data: { id: 'pcs_1' } } });
  await sendProductChatMessage('pcs_1', {
    text: 'Her', imageUrls: [], action: { type: 'answer', field: 'gender', value: 'her' },
  });
  expect(mockPost).toHaveBeenCalledWith('/retailer/product-chat/sessions/pcs_1/messages', {
    text: 'Her', imageUrls: [], action: { type: 'answer', field: 'gender', value: 'her' },
  });
});

test('a voice note is uploaded as one AAC file part and the transcript comes back unwrapped', async () => {
  mockPostMultipart.mockResolvedValue({ success: true, data: { text: 'blue kurta', language: 'en' } });
  const transcript = await transcribeProductChat('pcs_1', { uri: 'file:///cache/voice-9.aac' });
  expect(transcript).toEqual({ text: 'blue kurta', language: 'en' });
  const [url, form, config] = mockPostMultipart.mock.calls[0]!;
  expect(url).toBe('/retailer/product-chat/sessions/pcs_1/transcribe');
  expect(config).toEqual({ timeout: 60000 });
  const parts = (form as RecordingFormData).parts;
  expect(parts).toHaveLength(1);
  expect(parts[0]![0]).toBe('file');
  expect(parts[0]![1]).toEqual({ uri: 'file:///cache/voice-9.aac', name: 'voice.aac', type: 'audio/aac' });
});
