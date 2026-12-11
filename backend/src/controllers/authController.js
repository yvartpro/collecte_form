import asyncHandler from '../utils/asyncHandler.js';
import * as authService from '../services/authService.js';
import env from '../config/env.js';

const cookieOptions = {
  httpOnly: true,
  sameSite: 'lax',
  secure: env.nodeEnv === 'production',
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: '/',
};

export const register = asyncHandler(async (req, res) => {
  const result = await authService.register(req.body || {});
  res.cookie('access_token', result.token, cookieOptions);
  res.status(201).json(result);
});

export const login = asyncHandler(async (req, res) => {
  const result = await authService.login(req.body || {});
  res.cookie('access_token', result.token, cookieOptions);
  res.json(result);
});

export const logout = asyncHandler(async (req, res) => {
  res.clearCookie('access_token', { path: '/' });
  res.status(204).send();
});

export const me = asyncHandler(async (req, res) => {
  const user = await authService.getMe(req.auth.userId);
  res.json({ user });
});
