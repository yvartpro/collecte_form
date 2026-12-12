import asyncHandler from '../utils/asyncHandler.js';
import * as projectService from '../services/projectService.js';

export const create = asyncHandler(async (req, res) => {
  const payload = { ...(req.body || {}) };
  if (payload.organization_id === '') payload.organization_id = null;
  const project = await projectService.createProject(payload, req.auth.userId);
  res.status(201).json({ project });
});

export const list = asyncHandler(async (req, res) => {
  const projects = await projectService.listProjectsForUser(req.auth.userId, {
    organization_id: req.query.organization_id,
  });
  res.json({ projects });
});

export const getOne = asyncHandler(async (req, res) => {
  const project = await projectService.getProject(req.params.id, req.auth.userId);
  res.json({ project });
});

export const update = asyncHandler(async (req, res) => {
  const project = await projectService.updateProject(req.params.id, req.auth.userId, req.body || {});
  res.json({ project });
});

export const listMembers = asyncHandler(async (req, res) => {
  const members = await projectService.listProjectMembers(req.params.id, req.auth.userId);
  res.json({ members });
});

export const addMember = asyncHandler(async (req, res) => {
  const member = await projectService.addProjectMember(req.params.id, req.auth.userId, req.body || {});
  res.status(201).json({ member });
});
