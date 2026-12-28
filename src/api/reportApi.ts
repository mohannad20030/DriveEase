import { apiRequest } from './client'
import type { ReportSummary } from '../types/notification'

// Gets all the numbers of the reports page.
export function getReportSummary(): Promise<ReportSummary> {
  return apiRequest('/reports/summary')
}
