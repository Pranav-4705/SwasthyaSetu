import axios from 'axios';
import { getToken } from './auth';

export const api = axios.create({
  baseURL: process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001/api',
});

api.interceptors.request.use((config) => {
  const token = getToken();
  if (token) {
    config.headers = config.headers ?? {};
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

export function getErrorMessage(err: unknown) {
  if (axios.isAxiosError(err)) {
    const msg = (err.response?.data as any)?.message;
    if (typeof msg === 'string') return msg;
    if (typeof (err.response?.data as any)?.error?.message === 'string') return (err.response?.data as any).error.message;
    if (typeof err.message === 'string') return err.message;
  }
  if (err && typeof err === 'object' && 'message' in err && typeof (err as any).message === 'string') {
    return (err as any).message;
  }
  return 'Something went wrong';
}

