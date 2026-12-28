import type { Request, Response } from 'express'
import { validate } from '../middleware/validate.js'
import { listActivityLogs } from './activityLogService.js'
import { listActivityLogsQuerySchema } from './activityLogValidation.js'

// Sends the list of activity logs to the admin, page by page.
export async function getActivityLogs(req: Request, res: Response) {
  const query = validate(listActivityLogsQuerySchema, req.query)
  const logs = await listActivityLogs(query)
  return res.json(logs)
}
