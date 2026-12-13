import db from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { newId } from '../utils/ids.js';
import { assertProjectAccess } from './projectService.js';
import { assertValidDefinition, normalizeDefinition } from './formDefinitionService.js';
import { createHash } from 'crypto';

function assertPublishable(definition) {
  assertValidDefinition(definition);
  const fieldCount = (definition.sections || []).reduce((count, section) => count + (section.fields || []).length, 0);
  if (fieldCount < 1) throw new ApiError(400, 'A form needs at least one question before it can be published.');
}

function defaultDefinition(title) {
  return {
    title: title || 'Untitled form',
    version: 1,
    sections: [
      {
        id: newId(),
        title: 'Section 1',
        description: '',
        fields: [],
      },
    ],
  };
}

export async function createForm({ project_id, title, description, definition }, actorUserId) {
  if (!project_id) throw new ApiError(400, 'project_id is required');
  if (!title || !String(title).trim()) throw new ApiError(400, 'Form title is required');

  const { project } = await assertProjectAccess(project_id, actorUserId, ['manager', 'researcher']);

  return db.sequelize.transaction(async (t) => {
    const formId = newId();
    const versionId = newId();
    const def = normalizeDefinition(definition && typeof definition === 'object' ? definition : defaultDefinition(title));
    def.version = 1;
    assertValidDefinition(def);

    const form = await db.Form.create({
      id: formId,
      uuid: newId(),
      project_id: project.id,
      created_by: actorUserId,
      title: String(title).trim(),
      description: description || null,
      status: 'draft',
      latest_version_id: null,
      published_version_id: null,
    }, { transaction: t });

    const version = await db.FormVersion.create({
      id: versionId,
      uuid: newId(),
      form_id: formId,
      version_number: 1,
      status: 'draft',
      definition: def,
      checksum: createHash('sha256').update(JSON.stringify(def)).digest('hex'),
      published_at: null,
      created_by: actorUserId,
    }, { transaction: t });

    await form.update({ latest_version_id: version.id }, { transaction: t });
    return { form, version };
  });
}

export async function listFormsForProject(projectId, actorUserId) {
  const access = await assertProjectAccess(projectId, actorUserId);
  const effectiveRole = access.projectMember?.role || access.orgMember?.role;
  const isCollector = effectiveRole === 'investigator';
  const forms = await db.Form.findAll({
    where: { project_id: projectId },
    include: [
      { model: db.FormVersion, as: 'latestVersion' },
      { model: db.FormVersion, as: 'publishedVersion' },
    ],
    order: [['created_at', 'DESC']],
  });
  if (!isCollector) return forms;
  return forms.filter((form) => form.published_version_id).map((form) => {
    const record = form.toJSON();
    record.latestVersion = null;
    record.versions = [];
    record.status = 'published';
    return record;
  });
}

export async function getForm(formId, actorUserId) {
  const form = await db.Form.findByPk(formId, {
    include: [
      { model: db.FormVersion, as: 'versions', separate: true, order: [['version_number', 'DESC']] },
      { model: db.FormVersion, as: 'publishedVersion' },
      { model: db.FormVersion, as: 'latestVersion' },
    ],
  });
  if (!form) throw new ApiError(404, 'Form not found');
  const access = await assertProjectAccess(form.project_id, actorUserId);
  const effectiveRole = access.projectMember?.role || access.orgMember?.role;
  const isCollector = effectiveRole === 'investigator';
  if (isCollector) {
    if (!form.published_version_id || form.publishedVersion?.status !== 'published') {
      throw new ApiError(404, 'Form not found');
    }
    const record = form.toJSON();
    record.latestVersion = null;
    record.versions = [];
    record.status = 'published';
    return record;
  }
  return form;
}

export async function addVersion(formId, actorUserId, { definition, publish = false }) {
  const form = await db.Form.findByPk(formId);
  if (!form) throw new ApiError(404, 'Form not found');
  await assertProjectAccess(form.project_id, actorUserId, ['manager', 'researcher']);
  if (!definition || typeof definition !== 'object' || Array.isArray(definition)) throw new ApiError(400, 'definition (JSON object) is required');
  const normalizedDefinition = normalizeDefinition(definition);
  if (publish) assertPublishable(normalizedDefinition);
  else assertValidDefinition(normalizedDefinition);

  return db.sequelize.transaction(async (t) => {
    const max = await db.FormVersion.max('version_number', { where: { form_id: formId }, transaction: t });
    const nextNumber = (Number(max) || 0) + 1;
    normalizedDefinition.version = nextNumber;
    const version = await db.FormVersion.create({
      id: newId(),
      uuid: newId(),
      form_id: formId,
      version_number: nextNumber,
      status: publish ? 'published' : 'draft',
      definition: normalizedDefinition,
      checksum: createHash('sha256').update(JSON.stringify(normalizedDefinition)).digest('hex'),
      published_at: publish ? new Date() : null,
      created_by: actorUserId,
    }, { transaction: t });

    const updates = { latest_version_id: version.id };
    if (publish) {
      updates.published_version_id = version.id;
      updates.status = 'published';
    }
    await form.update(updates, { transaction: t });
    return { form, version };
  });
}

export async function publishVersion(formId, versionId, actorUserId) {
  const form = await db.Form.findByPk(formId);
  if (!form) throw new ApiError(404, 'Form not found');
  await assertProjectAccess(form.project_id, actorUserId, ['manager', 'researcher']);

  const version = await db.FormVersion.findOne({ where: { id: versionId, form_id: formId } });
  if (!version) throw new ApiError(404, 'Form version not found');
  if (version.status === 'published') {
    await form.update({ published_version_id: version.id, status: 'published' });
    return { form, version };
  }
  assertPublishable(version.definition);

  return db.sequelize.transaction(async (t) => {
    await version.update({ status: 'published', published_at: version.published_at || new Date() }, { transaction: t });
    await form.update({ published_version_id: version.id, status: 'published' }, { transaction: t });
    return { form, version };
  });
}

export async function getPublishedVersionForForm(formId, actorUserId) {
  const form = await db.Form.findByPk(formId);
  if (!form) throw new ApiError(404, 'Form not found');
  await assertProjectAccess(form.project_id, actorUserId);
  if (!form.published_version_id) throw new ApiError(400, 'Form has no published version');
  const version = await db.FormVersion.findByPk(form.published_version_id);
  if (!version || version.status !== 'published') throw new ApiError(404, 'Published form version not found');
  return { form, version };
}
