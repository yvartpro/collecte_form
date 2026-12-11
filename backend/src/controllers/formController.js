import asyncHandler from '../utils/asyncHandler.js';
import * as formService from '../services/formService.js';

export const create = asyncHandler(async (req, res) => {
  const result = await formService.createForm(req.body || {}, req.auth.userId);
  res.status(201).json(result);
});

export const listForProject = asyncHandler(async (req, res) => {
  const forms = await formService.listFormsForProject(req.params.projectId, req.auth.userId);
  res.json({ forms });
});

export const getOne = asyncHandler(async (req, res) => {
  const form = await formService.getForm(req.params.id, req.auth.userId);
  res.json({ form });
});

export const addVersion = asyncHandler(async (req, res) => {
  const result = await formService.addVersion(req.params.id, req.auth.userId, req.body || {});
  res.status(201).json(result);
});

export const publishVersion = asyncHandler(async (req, res) => {
  const result = await formService.publishVersion(req.params.id, req.params.versionId, req.auth.userId);
  res.json(result);
});

export const getPublished = asyncHandler(async (req, res) => {
  const result = await formService.getPublishedVersionForForm(req.params.id, req.auth.userId);
  res.json(result);
});
