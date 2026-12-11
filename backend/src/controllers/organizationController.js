import asyncHandler from '../utils/asyncHandler.js';
import * as orgService from '../services/organizationService.js';

export const create = asyncHandler(async (req, res) => {
  const org = await orgService.createOrganization(req.body || {}, req.auth.userId);
  res.status(201).json({ organization: org });
});

export const listMine = asyncHandler(async (req, res) => {
  const organizations = await orgService.listOrganizationsForUser(req.auth.userId);
  res.json({ organizations });
});

export const getOne = asyncHandler(async (req, res) => {
  const { org, membership } = await orgService.getOrganizationForUser(req.params.id, req.auth.userId);
  res.json({ organization: org, membership: { id: membership.id, role: membership.role, status: membership.status } });
});

export const listMembers = asyncHandler(async (req, res) => {
  const members = await orgService.listMembers(req.params.id, req.auth.userId);
  res.json({ members });
});

export const addMember = asyncHandler(async (req, res) => {
  const member = await orgService.addMember(req.params.id, req.auth.userId, req.body || {});
  res.status(201).json({ member });
});
