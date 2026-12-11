import asyncHandler from '../utils/asyncHandler.js';
import * as submissionService from '../services/submissionService.js';

export const listForProject = asyncHandler(async (req, res) => {
  const submissions = await submissionService.listSubmissionsForProject(req.params.projectId, req.auth.userId, {
    form_id: req.query.form_id,
  });
  res.json({ submissions });
});

export const create = asyncHandler(async (req, res) => {
  const result = await submissionService.createSubmission(req.body || {}, req.auth.userId);
  res.status(result.created ? 201 : 200).json(result);
});
