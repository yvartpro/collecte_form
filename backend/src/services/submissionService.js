import db from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { newId } from '../utils/ids.js';
import { assertProjectAccess } from './projectService.js';
import { validateAnswers } from './formDefinitionService.js';

export async function createSubmission(payload, actorUserId) {
  const { client_submission_id, project_id, form_id, form_version_id, answers, status, collected_at, submitted_at, device_id } = payload || {};
  if (!client_submission_id) throw new ApiError(400, 'client_submission_id is required');
  if (!project_id || !form_id || !form_version_id) throw new ApiError(400, 'project_id, form_id and form_version_id are required');
  if (!answers || typeof answers !== 'object') throw new ApiError(400, 'answers (JSON object) is required');

  await assertProjectAccess(project_id, actorUserId);

  const form = await db.Form.findByPk(form_id);
  if (!form || form.project_id !== project_id) throw new ApiError(400, 'Form does not belong to project');
  const version = await db.FormVersion.findOne({ where: { id: form_version_id, form_id } });
  if (!version || version.status !== 'published') throw new ApiError(400, 'Submissions require a published form version belonging to this form');
  const validation = validateAnswers(version.definition, answers);
  if (validation.errors.length) throw new ApiError(400, 'Submission answers are invalid.', validation.errors);

  // Idempotency: if the same client submission already exists, return it.
  const existing = await db.Submission.findOne({ where: { client_submission_id } });
  if (existing) {
    if (existing.submitted_by !== actorUserId) throw new ApiError(403, 'Submission belongs to another user');
    return { submission: existing, created: false };
  }

  const submission = await db.Submission.create({
    id: newId(),
    client_submission_id,
    project_id,
    form_id,
    form_version_id,
    submitted_by: actorUserId,
    device_id: device_id || null,
    answers: validation.answers,
    status: 'submitted',
    collected_at: collected_at ? new Date(collected_at) : null,
    submitted_at: submitted_at ? new Date(submitted_at) : new Date(),
    synced_at: new Date(),
  });

  return { submission, created: true };
}

export async function listSubmissionsForProject(projectId, actorUserId, { form_id } = {}) {
  await assertProjectAccess(projectId, actorUserId, ['manager', 'researcher']);
  const where = { project_id: projectId };
  if (form_id) where.form_id = form_id;
  return db.Submission.findAll({
    where,
    include: [
      { model: db.User, as: 'submitter', attributes: ['id', 'first_name', 'last_name', 'email'] },
      { model: db.Form, as: 'form', attributes: ['id', 'title'] },
      { model: db.FormVersion, as: 'formVersion', attributes: ['id', 'version_number', 'definition'] },
    ],
    order: [['created_at', 'DESC']],
    limit: 500,
  });
}
