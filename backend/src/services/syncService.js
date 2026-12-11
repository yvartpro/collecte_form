import db from '../models/index.js';
import ApiError from '../utils/ApiError.js';
import { newId } from '../utils/ids.js';
import { createSubmission } from './submissionService.js';

/**
 * Batch sync endpoint. Accepts an array of submissions and processes each
 * independently (idempotent by client_submission_id). Returns per-item results.
 */
export async function syncSubmissions({ submissions, device } = {}, actorUserId) {
  if (!Array.isArray(submissions)) throw new ApiError(400, 'submissions must be an array');
  if (submissions.length > 200) throw new ApiError(400, 'Maximum 200 submissions per batch');

  const logId = newId();
  const startedAt = new Date();
  const results = [];
  let successCount = 0;
  let failedCount = 0;

  // Upsert device record if provided.
  let deviceId = null;
  if (device && device.uuid) {
    const [dev] = await db.Device.findOrCreate({
      where: { uuid: device.uuid },
      defaults: {
        id: newId(),
        uuid: device.uuid,
        user_id: actorUserId,
        label: device.label || null,
        platform: device.platform || null,
        last_seen_at: new Date(),
        metadata: device.metadata || null,
      },
    });
    await dev.update({ user_id: actorUserId, last_seen_at: new Date(), label: device.label ?? dev.label, platform: device.platform ?? dev.platform });
    deviceId = dev.id;
  }

  for (const item of submissions) {
    try {
      const payload = { ...item, device_id: item.device_id || deviceId };
      const { submission, created } = await createSubmission(payload, actorUserId);
      results.push({
        client_submission_id: item.client_submission_id,
        status: 'ok',
        created,
        server_id: submission.id,
        synced_at: submission.synced_at,
      });
      successCount++;
    } catch (err) {
      failedCount++;
      results.push({
        client_submission_id: item?.client_submission_id || null,
        status: 'error',
        message: err.message || 'Failed to sync submission',
        code: err.statusCode || 500,
      });
    }
  }

  const summary = { total: submissions.length, success: successCount, failed: failedCount };
  await db.SyncLog.create({
    id: logId,
    user_id: actorUserId,
    device_id: deviceId,
    direction: 'push',
    status: failedCount === 0 ? 'success' : successCount === 0 ? 'failed' : 'partial',
    summary,
    started_at: startedAt,
    finished_at: new Date(),
  });

  return { summary, results };
}
