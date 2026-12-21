import { apiRequest } from './client'
import type { ReportSummary } from '../types/notification'

export function getReportSummary(): Promise<ReportSummary> {
  return apiRequest('/reports/summary')
}
