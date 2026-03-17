export type AuthedUser = {
  id: string;
  email: string;
  name: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'MEDICAL_OFFICER' | 'ASHA_WORKER' | 'HOSPITAL_STAFF' | 'CITIZEN';
};

const TOKEN_KEY = 'ss_token';
const USER_KEY = 'ss_user';

export function getToken() {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(TOKEN_KEY);
}

export function setSession(token: string, user: AuthedUser) {
  window.localStorage.setItem(TOKEN_KEY, token);
  window.localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearSession() {
  window.localStorage.removeItem(TOKEN_KEY);
  window.localStorage.removeItem(USER_KEY);
}

export function getUser(): AuthedUser | null {
  if (typeof window === 'undefined') return null;
  const raw = window.localStorage.getItem(USER_KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as AuthedUser;
  } catch {
    return null;
  }
}

export function defaultRouteForRole(role: AuthedUser['role']) {
  if (role === 'ASHA_WORKER') return '/worker';
  if (role === 'HOSPITAL_STAFF') return '/infrastructure';
  if (role === 'CITIZEN') return '/citizen';
  return '/admin';
}

