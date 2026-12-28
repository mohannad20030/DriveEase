import type { Request, Response } from 'express'
import { getReportSummary } from './reportService.js'

// Sends all the numbers of the reports page.
export async function getSummary(_req: Request, res: Response) {
  const summary = await getReportSummary()
  return res.json(summary)
}
