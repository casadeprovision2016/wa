export type AuthUser = {
  sub: string;
  username: string;
  email: string | null;
  name: string | null;
  roles: string[];
};

export type AuthSession = {
  user: AuthUser;
  accessToken: string;
  refreshToken: string | null;
  idToken: string | null;
  expiresAt: number;
};

export type OIDCDiscovery = {
  issuer: string;
  authorization_endpoint: string;
  token_endpoint: string;
  end_session_endpoint: string;
  jwks_uri: string;
  userinfo_endpoint?: string;
};

export type OIDCTokenResponse = {
  access_token: string;
  refresh_token?: string;
  id_token?: string;
  token_type: string;
  expires_in: number;
  scope?: string;
};

export type OIDCErrorResponse = {
  error: string;
  error_description?: string;
};
