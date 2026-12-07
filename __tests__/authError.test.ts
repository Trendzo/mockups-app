import { AxiosError, AxiosHeaders } from 'axios';
import { normalizeAuthError } from '../src/api/auth';

const failure = (status: number, error: object) =>
  new AxiosError('failed', 'ERR_BAD_REQUEST', undefined, undefined, {
    status,
    statusText: '',
    headers: {},
    config: { headers: new AxiosHeaders() },
    data: { success: false, error },
  });

it('keeps validation issues as an array so forms can highlight the fields', () => {
  const issues = [{ instancePath: '/gstin', message: 'Invalid' }];
  const result = normalizeAuthError(failure(422, { code: 'validation_error', details: issues }));
  expect(result.details).toEqual(issues);
});

it('lifts the upload token out of the details', () => {
  const result = normalizeAuthError(
    failure(401, { code: 'invalid_credentials', details: { onboardingToken: 'tok' } }),
  );
  expect(result.onboardingToken).toBe('tok');
  expect(result.details).toEqual({});
});
