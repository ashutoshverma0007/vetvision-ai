import 'dotenv/config';
import { describe, it, expect } from 'vitest';
import { screeningReportService } from '../src/services/screening-report.service.js';
import { prisma } from '../src/prisma.js';
import { UserRole } from '@vetvision/shared-types';

describe('Intelligent Screening Report & PDF Export Service', () => {
  it('1. Generates structured screening report with explainable triage and disclaimer', async () => {
    // Find Bella's scan seeded in database
    const scan = await prisma.scan.findFirst({
      include: { animal: true, prediction: true }
    });

    if (!scan) {
      console.warn('Skipping test: no scan seeded in database');
      return;
    }

    const mockUser = {
      id: scan.uploadedBy,
      email: 'owner@vetvision.ai',
      role: UserRole.OWNER,
      firstName: 'John',
      lastName: 'Dutton'
    };

    const report = await screeningReportService.getOrCreateReport(scan.id, mockUser);

    expect(report.reportNumber).toMatch(/^REP-\d{8}-[A-Z0-9]+$/);
    expect(report.priorityLevel).toBeDefined();
    expect(report.priorityScore).toBeGreaterThanOrEqual(0);
    expect(Array.isArray(report.priorityReasons)).toBe(true);
    expect(report.clinicalDisclaimer).toContain('AI-ASSISTED SCREENING REPORT');
    expect(report.recommendedAction).toBeDefined();
  });

  it('2. Compiles binary PDF document adhering to PDF 1.3+ specifications with magic bytes %PDF-', async () => {
    const scan = await prisma.scan.findFirst({
      include: { animal: true, prediction: true }
    });

    if (!scan) return;

    const mockUser = {
      id: scan.uploadedBy,
      email: 'owner@vetvision.ai',
      role: UserRole.OWNER,
      firstName: 'John',
      lastName: 'Dutton'
    };

    const pdfBuffer = await screeningReportService.generatePdfReport(scan.id, mockUser);

    expect(Buffer.isBuffer(pdfBuffer)).toBe(true);
    expect(pdfBuffer.length).toBeGreaterThan(1000); // Must be a substantial PDF file

    // Check PDF magic bytes header "%PDF-"
    const magicHeader = pdfBuffer.slice(0, 5).toString('ascii');
    expect(magicHeader).toBe('%PDF-');
  });
});
