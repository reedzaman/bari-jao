export type VnocLoginUser = {
  userid: string;
  username: string;
  name?: string;
  surname?: string;
  roleid?: string;
  type?: number;
  userip?: string;
  lang?: string;
  timezone?: string;
  sessionid: string;
  secret?: string;
};

export type AuthUser = {
  id: string;
  username: string;
  name: string;
  initials: string;
};

export type AuthSession = {
  token: string;
  secret?: string;
  user: AuthUser;
  issuedAt: string;
};

export type LoginCredentials = {
  username: string;
  password: string;
};

export type VnocApiErrorPayload = {
  code: number;
  message: string;
  data?: string;
};

export type VnocRpcResponse<TResult> = {
  jsonrpc: '2.0';
  result?: TResult;
  error?: VnocApiErrorPayload;
  id: number;
};
