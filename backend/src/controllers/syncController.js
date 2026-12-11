import asyncHandler from '../utils/asyncHandler.js';
import * as syncService from '../services/syncService.js';

export const pushSubmissions = asyncHandler(async (req, res) => {
  const result = await syncService.syncSubmissions(req.body || {}, req.auth.userId);
  res.json(result);
});
