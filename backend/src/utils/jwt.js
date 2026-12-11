import jwt from 'jsonwebtoken';
import env from '../config/env.js';

export function signAccessToken(payload) {
  return jwt.sign(payload, env.auth.jwtSecret, { expiresIn: env.auth.jwtExpiresIn });
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.auth.jwtSecret);
}
