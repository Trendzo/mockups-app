jest.mock('../src/api/client', () => ({
  http: { get: jest.fn(), put: jest.fn(), post: jest.fn() },
  postMultipart: jest.fn(),
  unwrapEnvelope: (payload: { data?: unknown }) => payload?.data ?? payload,
}));
jest.mock('../src/utils/image', () => ({ toFormFile: jest.fn((f) => f) }));

import { http, postMultipart } from '../src/api/client';
import {
  getVerification,
  saveVerificationDetails,
  saveVerificationDocument,
  submitVerification,
  uploadVerificationFile,
} from '../src/api/verification';

const h = http as unknown as { get: jest.Mock; put: jest.Mock; post: jest.Mock };

beforeEach(() => {
  h.get.mockReset().mockResolvedValue({ data: { data: { cycle: null } } });
  h.put.mockReset().mockResolvedValue({ data: { data: { id: 'cyc_1' } } });
  h.post.mockReset().mockResolvedValue({ data: { data: { id: 'cyc_1' } } });
  (postMultipart as jest.Mock).mockReset();
});

it('reads the whole verification state in one call', async () => {
  await expect(getVerification()).resolves.toEqual({ cycle: null });
  expect(h.get).toHaveBeenCalledWith('/retailer/verification');
});

it('saves the draft details as a partial patch', async () => {
  await saveVerificationDetails({ gstin: '27ABCDE1234F1Z5' });
  expect(h.put).toHaveBeenCalledWith('/retailer/verification/details', { gstin: '27ABCDE1234F1Z5' });
});

it('attaches an uploaded file to a document slot by kind', async () => {
  await saveVerificationDocument('gstin_certificate', 'https://files.example/a.jpg');
  expect(h.put).toHaveBeenCalledWith('/retailer/verification/documents/gstin_certificate', {
    url: 'https://files.example/a.jpg',
  });
});

it('submits with an optional note, trimmed, and without one when blank', async () => {
  await submitVerification('  please check  ');
  expect(h.post).toHaveBeenLastCalledWith('/retailer/verification/submit', { note: 'please check' });
  await submitVerification('   ');
  expect(h.post).toHaveBeenLastCalledWith('/retailer/verification/submit', {});
  await submitVerification();
  expect(h.post).toHaveBeenLastCalledWith('/retailer/verification/submit', {});
});

it('uploads documents with the kyc purpose so the server validates and keeps them private', async () => {
  (postMultipart as jest.Mock).mockResolvedValue({ data: { url: 'https://files.example/kyc.jpg' } });
  await expect(uploadVerificationFile({ uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg' })).resolves.toEqual({
    url: 'https://files.example/kyc.jpg',
  });
  expect(postMultipart).toHaveBeenCalledWith('/uploads?purpose=kyc-document', expect.any(FormData));
});
