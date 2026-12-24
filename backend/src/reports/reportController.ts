import type { Request, Response } from 'express'
import { getReportSummary } from './reportService.js'

export async function getSummary(_req: Request, res: Response) {
  const summary = await getReportSummary()
  return res.json(summary)
}
