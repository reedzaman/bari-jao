export type UserSession = {
  token: string;
  user: {
    id: string;
    name: string;
    initials: string;
    email: string;
  };
};

export async function signIn(email: string, password: string): Promise<UserSession> {
  if (!email.trim() || !password.trim()) {
    throw new Error('Email and password are required.');
  }

  return {
    token: 'mock-session-token',
    user: {
      id: 'user-1',
      name: 'Farhana Ahmed',
      initials: 'FA',
      email,
    },
  };
}
