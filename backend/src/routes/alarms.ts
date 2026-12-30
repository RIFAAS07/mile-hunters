import { Router } from 'express';
import { z } from 'zod';
import { execute, queryAll, queryOne } from '../db';
import { AppError } from '../middleware/errorHandler';
import type { AlarmDTO, AlarmRow } from '../types';

const router = Router();

const alarmSchema = z.object({
  label: z.string().trim().min(1).max(80).default('Morning Walk'),
  workout_type: z.enum(['walk', 'run']).default('walk'),
  time_hhmm: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Time must be HH:MM (24h format)'),
  days: z.array(z.number().int().min(0).max(6)).min(0).max(7).default([1, 2, 3, 4, 5]),
  enabled: z.boolean().default(true),
  ring_mode: z.enum(['tone', 'tts', 'custom_audio', 'recorded_voice']).default('tone'),
  tone_id: z.string().trim().min(1).max(50).default('sunrise_chime'),
  custom_audio_name: z.string().max(160).optional().default(''),
  tts_message: z
    .string()
    .max(300)
    .optional()
    .default('Good morning! Time for your morning walk.'),
  tts_lang: z.string().max(20).optional().default('en-IN'),
  volume: z.number().min(0).max(1).default(0.9),
  vibrate: z.boolean().default(true),
  snooze_mins: z.number().int().min(1).max(30).default(5),
  loop_ring: z.boolean().default(true),
});

const alarmPatchSchema = alarmSchema.partial();

function rowToDto(row: AlarmRow): AlarmDTO {
  let days: number[] = [];
  try {
    const parsed = JSON.parse(row.days_json);
    if (Array.isArray(parsed)) {
      days = parsed.filter((d): d is number => typeof d === 'number' && d >= 0 && d <= 6);
    }
  } catch {
    days = [];
  }

  return {
    id: row.id,
    label: row.label,
    workout_type: row.workout_type,
    time_hhmm: row.time_hhmm,
    days,
    enabled: row.enabled === 1,
    ring_mode: row.ring_mode,
    tone_id: row.tone_id,
    custom_audio_name: row.custom_audio_name ?? '',
    tts_message: row.tts_message ?? '',
    tts_lang: row.tts_lang ?? 'en-IN',
    volume: row.volume,
    vibrate: row.vibrate === 1,
    snooze_mins: row.snooze_mins,
    loop_ring: row.loop_ring === 1,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

// GET /api/alarms
router.get('/', (_req, res, next) => {
  try {
    const rows = queryAll<AlarmRow>(
      'SELECT * FROM alarms WHERE user_id = 1 ORDER BY time_hhmm ASC, id ASC'
    );
    res.json({ alarms: rows.map(rowToDto) });
  } catch (err) {
    next(err);
  }
});

// POST /api/alarms
router.post('/', (req, res, next) => {
  try {
    const data = alarmSchema.parse(req.body);
    const result = execute(
      `INSERT INTO alarms (
        user_id, label, workout_type, time_hhmm, days_json, enabled,
        ring_mode, tone_id, custom_audio_name, tts_message, tts_lang,
        volume, vibrate, snooze_mins, loop_ring
      ) VALUES (1, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        data.label,
        data.workout_type,
        data.time_hhmm,
        JSON.stringify(Array.from(new Set(data.days)).sort()),
        data.enabled ? 1 : 0,
        data.ring_mode,
        data.tone_id,
        data.custom_audio_name ?? '',
        data.tts_message ?? '',
        data.tts_lang ?? 'en-IN',
        data.volume,
        data.vibrate ? 1 : 0,
        data.snooze_mins,
        data.loop_ring ? 1 : 0,
      ]
    );

    const created = queryOne<AlarmRow>('SELECT * FROM alarms WHERE id = ?', [
      result.lastInsertRowid,
    ]);
    res.status(201).json({ alarm: created ? rowToDto(created) : null });
  } catch (err) {
    next(err);
  }
});

// PUT /api/alarms/:id
router.put('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid alarm ID.', 400);
    }
    const existing = queryOne<AlarmRow>('SELECT * FROM alarms WHERE id = ? AND user_id = 1', [id]);
    if (!existing) {
      throw new AppError('Alarm not found.', 404);
    }

    const patch = alarmPatchSchema.parse(req.body);
    const nextDays =
      patch.days !== undefined
        ? JSON.stringify(Array.from(new Set(patch.days)).sort())
        : existing.days_json;

    execute(
      `UPDATE alarms
       SET label = ?, workout_type = ?, time_hhmm = ?, days_json = ?, enabled = ?,
           ring_mode = ?, tone_id = ?, custom_audio_name = ?, tts_message = ?, tts_lang = ?,
           volume = ?, vibrate = ?, snooze_mins = ?, loop_ring = ?, updated_at = datetime('now')
       WHERE id = ? AND user_id = 1`,
      [
        patch.label ?? existing.label,
        patch.workout_type ?? existing.workout_type,
        patch.time_hhmm ?? existing.time_hhmm,
        nextDays,
        patch.enabled !== undefined ? (patch.enabled ? 1 : 0) : existing.enabled,
        patch.ring_mode ?? existing.ring_mode,
        patch.tone_id ?? existing.tone_id,
        patch.custom_audio_name ?? existing.custom_audio_name,
        patch.tts_message ?? existing.tts_message,
        patch.tts_lang ?? existing.tts_lang,
        patch.volume ?? existing.volume,
        patch.vibrate !== undefined ? (patch.vibrate ? 1 : 0) : existing.vibrate,
        patch.snooze_mins ?? existing.snooze_mins,
        patch.loop_ring !== undefined ? (patch.loop_ring ? 1 : 0) : existing.loop_ring,
        id,
      ]
    );

    const updated = queryOne<AlarmRow>('SELECT * FROM alarms WHERE id = ?', [id]);
    res.json({ alarm: updated ? rowToDto(updated) : null });
  } catch (err) {
    next(err);
  }
});

// DELETE /api/alarms/:id
router.delete('/:id', (req, res, next) => {
  try {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      throw new AppError('Invalid alarm ID.', 400);
    }
    const result = execute('DELETE FROM alarms WHERE id = ? AND user_id = 1', [id]);
    if (result.changes === 0) {
      throw new AppError('Alarm not found.', 404);
    }
    res.json({ deleted: true, id });
  } catch (err) {
    next(err);
  }
});

export default router;
