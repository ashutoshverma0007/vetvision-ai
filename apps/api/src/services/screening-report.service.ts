import PDFDocument from 'pdfkit';
import { prisma } from '../prisma.js';
import { storage } from '../storage/index.js';
import { priorityAssessmentService } from './priority-assessment.service.js';
import { AuthenticatedUser } from '../middleware/auth.middleware.js';
import {
  PredictedClass,
  PredictionStatus,
  ScreeningPriority,
  UserRole
} from '@vetvision/shared-types';
import { ForbiddenError, NotFoundError } from '../errors.js';
import { logger } from '../logger.js';

export class ScreeningReportService {
  /**
   * Retrieves or creates a structured screening report for a completed scan.
   */
  public async getOrCreateReport(scanId: string, user: AuthenticatedUser) {
    const scan = await prisma.scan.findUnique({
      where: { id: scanId },
      include: {
        animal: {
          include: {
            owner: {
              select: {
                id: true,
                firstName: true,
                lastName: true,
                email: true,
                phone: true
              }
            }
          }
        },
        fileAsset: true,
        prediction: {
          include: {
            modelVersion: true
          }
        },
        screeningReport: true
      }
    });

    if (!scan) {
      throw new NotFoundError('Scan not found');
    }

    // Role check: Owner can view own animal; Vet can view assigned or requested; Admin can view all
    if (user.role === UserRole.OWNER && scan.animal.ownerId !== user.id) {
      throw new ForbiddenError('Not authorized to access reports for this animal');
    }

    if (user.role === UserRole.VETERINARIAN) {
      const consultation = await prisma.consultation.findFirst({
        where: {
          animalId: scan.animalId,
          OR: [{ veterinarianId: user.id }, { veterinarianId: null }]
        }
      });
      if (!consultation && scan.animal.ownerId !== user.id) {
        throw new ForbiddenError('Not authorized to access reports without clinical assignment');
      }
    }

    // If report already exists, return it with scan and animal
    if (scan.screeningReport) {
      return {
        ...scan.screeningReport,
        scan,
        animal: scan.animal
      };
    }

    // Otherwise, generate report now
    return this.generateReportForScan(scan);
  }

  /**
   * Internal generator that computes priority, historical trends, and saves to database.
   */
  public async generateReportForScan(scan: any) {
    const animalId = scan.animalId;

    // Pull historical scans for this animal to identify progression
    const pastScans = await prisma.scan.findMany({
      where: {
        animalId,
        id: { not: scan.id },
        completedAt: { not: null }
      },
      include: {
        prediction: true
      },
      orderBy: { captureTimestamp: 'desc' },
      take: 5
    });

    let trend = 'Initial baseline screening evaluation';
    let hasDeteriorated = false;
    const lastScan = pastScans[0];

    if (lastScan && lastScan.prediction?.predictedClass) {
      const prevClass = lastScan.prediction.predictedClass;
      const currentClass = scan.prediction?.predictedClass;

      if (
        (prevClass === PredictedClass.NORMAL && currentClass === PredictedClass.MILD) ||
        (prevClass === PredictedClass.NORMAL && currentClass === PredictedClass.SEVERE) ||
        (prevClass === PredictedClass.MILD && currentClass === PredictedClass.SEVERE)
      ) {
        trend = `Progression detected from ${prevClass} to ${currentClass}`;
        hasDeteriorated = true;
      } else if (prevClass === currentClass) {
        trend = `Consistent cutaneous presentation (${currentClass})`;
      } else {
        trend = `Improvement or resolution observed from ${prevClass} to ${currentClass}`;
      }
    }

    // Run priority evaluation
    const ownerSymptoms = (scan.ownerSymptoms as any) || null;
    const assessment = priorityAssessmentService.evaluate({
      predictedClass: scan.prediction?.predictedClass,
      predictionStatus: scan.prediction?.status || PredictionStatus.MODEL_UNAVAILABLE,
      confidence: scan.prediction?.confidence,
      normalProbability: scan.prediction?.normalProbability,
      mildProbability: scan.prediction?.mildProbability,
      severeProbability: scan.prediction?.severeProbability,
      ownerSymptoms,
      previousScansCount: pastScans.length,
      hasDeterioratedFromHistory: hasDeteriorated
    });

    // Create unique report number: REP-YYYYMMDD-XXXX
    const dateStr = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const randSuffix = Math.random().toString(36).substring(2, 6).toUpperCase();
    const reportNumber = `REP-${dateStr}-${randSuffix}`;

    const report = await prisma.screeningReport.upsert({
      where: { scanId: scan.id },
      update: {
        priorityLevel: assessment.priorityLevel,
        priorityScore: assessment.priorityScore,
        priorityReasons: assessment.reasons,
        ownerSymptoms,
        summary: assessment.summary,
        recommendedAction: assessment.recommendedAction,
        clinicalDisclaimer: assessment.clinicalDisclaimer,
        historicalComparison: {
          previousScansCount: pastScans.length,
          trend,
          lastScanDate: lastScan?.captureTimestamp ? new Date(lastScan.captureTimestamp).toISOString() : null,
          lastPrediction: lastScan?.prediction?.predictedClass || null
        }
      },
      create: {
        reportNumber,
        scanId: scan.id,
        animalId: scan.animalId,
        priorityLevel: assessment.priorityLevel,
        priorityScore: assessment.priorityScore,
        priorityReasons: assessment.reasons,
        ownerSymptoms,
        summary: assessment.summary,
        recommendedAction: assessment.recommendedAction,
        clinicalDisclaimer: assessment.clinicalDisclaimer,
        historicalComparison: {
          previousScansCount: pastScans.length,
          trend,
          lastScanDate: lastScan?.captureTimestamp ? new Date(lastScan.captureTimestamp).toISOString() : null,
          lastPrediction: lastScan?.prediction?.predictedClass || null
        }
      }
    });

    logger.event('SCREENING_REPORT_GENERATED', {
      reportId: report.id,
      reportNumber: report.reportNumber,
      scanId: scan.id,
      priorityLevel: report.priorityLevel
    });

    return {
      ...report,
      scan,
      animal: scan.animal
    };
  }

  /**
   * Generates a professional, multi-section PDF screening report.
   */
  public async generatePdfReport(scanId: string, user: AuthenticatedUser): Promise<Buffer> {
    const reportData = await this.getOrCreateReport(scanId, user);
    const { scan, animal } = reportData;

    // Preload image buffer from active storage backend (local, database, or S3)
    let scanImageBuffer: Buffer | null = null;
    if (scan.fileAsset?.storageKey) {
      try {
        scanImageBuffer = await storage.getFileBuffer(scan.fileAsset.storageKey);
      } catch {
        scanImageBuffer = null;
      }
    }

    return new Promise<Buffer>((resolve, reject) => {
      try {
        const doc = new PDFDocument({
          size: 'A4',
          margin: 36,
          info: {
            Title: `VetVision AI Screening Report - ${reportData.reportNumber}`,
            Author: 'VetVision AI Clinical Platform',
            Subject: `Health Screening Report for ${animal.name}`,
            Keywords: 'Veterinary, AI Screening, Lumpy Skin Disease, Cattle Health'
          }
        });

        const buffers: Buffer[] = [];
        doc.on('data', buffers.push.bind(buffers));
        doc.on('end', () => {
          const pdfBuffer = Buffer.concat(buffers);
          resolve(pdfBuffer);
        });

        // ---------------------------------------------------------------------
        // Header Banner (VetVision Branding)
        // ---------------------------------------------------------------------
        doc.rect(36, 36, 523, 60).fill('#047857'); // Emerald green header
        doc.fillColor('#FFFFFF').fontSize(20).font('Helvetica-Bold').text('VETVISION AI', 52, 48);
        doc.fontSize(10).font('Helvetica').text('Clinical Veterinary Screening System', 52, 72);

        doc.fillColor('#FFFFFF').fontSize(11).font('Helvetica-Bold')
          .text('ANIMAL HEALTH SCREENING REPORT', 300, 48, { align: 'right', width: 245 });
        doc.fontSize(9).font('Helvetica')
          .text(`Report ID: ${reportData.reportNumber}`, 300, 64, { align: 'right', width: 245 })
          .text(`Generated: ${new Date(reportData.createdAt).toLocaleDateString()}`, 300, 78, { align: 'right', width: 245 });

        let currentY = 110;

        // ---------------------------------------------------------------------
        // Priority Triage Badge Banner
        // ---------------------------------------------------------------------
        let priorityBg = '#E0F2FE';
        let priorityColor = '#0369A1';
        let priorityText = 'ROUTINE';

        switch (reportData.priorityLevel) {
          case ScreeningPriority.URGENT_REVIEW:
            priorityBg = '#FEE2E2';
            priorityColor = '#B91C1C';
            priorityText = 'URGENT REVIEW';
            break;
          case ScreeningPriority.HIGH:
            priorityBg = '#FFEDD5';
            priorityColor = '#C2410C';
            priorityText = 'HIGH PRIORITY';
            break;
          case ScreeningPriority.MODERATE:
            priorityBg = '#FEF3C7';
            priorityColor = '#B45309';
            priorityText = 'MODERATE PRIORITY';
            break;
          case ScreeningPriority.ROUTINE:
          default:
            priorityBg = '#DCFCE7';
            priorityColor = '#15803D';
            priorityText = 'ROUTINE EVALUATION';
            break;
        }

        doc.rect(36, currentY, 523, 30).fill(priorityBg);
        doc.fillColor(priorityColor).font('Helvetica-Bold').fontSize(11)
          .text(`TRIAGE STATUS: ${priorityText} (Score: ${reportData.priorityScore}/100)`, 48, currentY + 9);
        doc.font('Helvetica').fontSize(9).fillColor('#374151')
          .text('Decision support category — not a medical diagnosis', 320, currentY + 10, { align: 'right', width: 225 });

        currentY += 40;

        // ---------------------------------------------------------------------
        // Demographics Box (Two Columns: Animal & Owner)
        // ---------------------------------------------------------------------
        doc.rect(36, currentY, 523, 75).strokeColor('#E5E7EB').fillAndStroke('#F9FAFB', '#D1D5DB');

        doc.fillColor('#111827').font('Helvetica-Bold').fontSize(10).text('PATIENT IDENTIFICATION', 48, currentY + 8);
        doc.font('Helvetica').fontSize(9).fillColor('#374151');
        doc.text(`Name: ${animal.name}`, 48, currentY + 24);
        doc.text(`Species: ${animal.species}`, 48, currentY + 38);
        doc.text(`Breed: ${animal.breed || 'Not specified'}`, 48, currentY + 52);
        doc.text(`Sex / Weight: ${animal.sex || 'Unknown'} / ${animal.weight ? animal.weight + ' kg' : 'N/A'}`, 48, currentY + 66);

        doc.fillColor('#111827').font('Helvetica-Bold').fontSize(10).text('OWNER & SCAN CONTEXT', 310, currentY + 8);
        doc.font('Helvetica').fontSize(9).fillColor('#374151');
        doc.text(`Owner: ${animal.owner?.firstName} ${animal.owner?.lastName}`, 310, currentY + 24);
        doc.text(`Contact: ${animal.owner?.email || 'N/A'} | ${animal.owner?.phone || 'N/A'}`, 310, currentY + 38);
        doc.text(`Anatomical Region: ${scan.bodyPart || 'Skin / Lateral Body'}`, 310, currentY + 52);
        doc.text(`Capture Date: ${new Date(scan.captureTimestamp).toLocaleString()}`, 310, currentY + 66);

        currentY += 85;

        // ---------------------------------------------------------------------
        // AI Screening Evaluation & Probability Bar Chart
        // ---------------------------------------------------------------------
        doc.fillColor('#111827').font('Helvetica-Bold').fontSize(11).text('AI SCREENING INFERENCE (EfficientNet-B0)', 36, currentY);
        currentY += 16;

        const pred = scan.prediction;
        const normProb = pred?.normalProbability ?? 0;
        const mildProb = pred?.mildProbability ?? 0;
        const severeProb = pred?.severeProbability ?? 0;
        const conf = pred?.confidence ?? 0;

        // Table / Bar Container
        doc.rect(36, currentY, 523, 85).strokeColor('#E5E7EB').fillAndStroke('#FFFFFF', '#E5E7EB');

        doc.font('Helvetica-Bold').fontSize(9).fillColor('#1F2937');
        doc.text(`Predicted Class: ${pred?.predictedClass || 'REVIEW_REQUIRED'}`, 48, currentY + 10);
        doc.font('Helvetica').fontSize(9).fillColor('#4B5563');
        doc.text(`Model Confidence: ${(conf * 100).toFixed(1)}% | Status: ${pred?.status || 'N/A'} | Latency: ${pred?.inferenceTimeMs ? pred.inferenceTimeMs + 'ms' : 'N/A'}`, 240, currentY + 10);

        // Probability bars
        const drawBar = (label: string, prob: number, y: number, color: string) => {
          doc.font('Helvetica').fontSize(8.5).fillColor('#374151').text(label, 48, y);
          doc.font('Helvetica-Bold').text(`${(prob * 100).toFixed(1)}%`, 210, y);
          // Background track
          doc.rect(260, y + 1, 280, 8).fill('#E5E7EB');
          // Filled bar
          if (prob > 0.005) {
            doc.rect(260, y + 1, Math.min(280, prob * 280), 8).fill(color);
          }
        };

        drawBar('Normal (No lesions)', normProb, currentY + 30, '#10B981');
        drawBar('Mild (Localized nodules)', mildProb, currentY + 46, '#F59E0B');
        drawBar('Severe (Diffuse eruption / Necrosis)', severeProb, currentY + 62, '#EF4444');

        currentY += 95;

        // ---------------------------------------------------------------------
        // Embedded Diagnostic Image (works across local, database, or S3 storage)
        // ---------------------------------------------------------------------
        let imageDrawn = false;
        if (scanImageBuffer) {
          try {
            // Draw thumbnail image on the left, triage reasons on the right
            doc.image(scanImageBuffer, 36, currentY, { width: 140, height: 110, fit: [140, 110] });
            imageDrawn = true;
          } catch {
            imageDrawn = false;
          }
        }

        const detailsLeft = imageDrawn ? 190 : 36;
        const detailsWidth = imageDrawn ? 369 : 523;

        // Triage Reasons
        doc.fillColor('#111827').font('Helvetica-Bold').fontSize(10).text('EXPLAINABLE TRIAGE REASONS', detailsLeft, currentY);
        let reasonY = currentY + 14;
        doc.font('Helvetica').fontSize(8).fillColor('#374151');

        const reasonsList = (reportData.priorityReasons as string[]) || [];
        for (const reason of reasonsList.slice(0, 5)) {
          doc.text(`• ${reason}`, detailsLeft, reasonY, { width: detailsWidth });
          reasonY += 14;
        }

        currentY = Math.max(currentY + 115, reasonY + 10);

        // ---------------------------------------------------------------------
        // Owner-Reported Symptoms & Longitudinal History
        // ---------------------------------------------------------------------
        doc.rect(36, currentY, 523, 50).strokeColor('#E5E7EB').fillAndStroke('#F9FAFB', '#E5E7EB');

        doc.fillColor('#111827').font('Helvetica-Bold').fontSize(9).text('OWNER-REPORTED SYMPTOMS:', 48, currentY + 8);
        doc.font('Helvetica').fontSize(8.5).fillColor('#4B5563');
        const ownerSymp = reportData.ownerSymptoms as any;
        const symptomsArr = ownerSymp?.symptoms || [];
        const symptomsStr = symptomsArr.length > 0 ? symptomsArr.join(', ').replace(/_/g, ' ') : 'No specific critical symptoms flagged by owner';
        const notesStr = ownerSymp?.symptomNotes ? ` | Notes: "${ownerSymp.symptomNotes}"` : '';
        doc.text(symptomsStr + notesStr, 48, currentY + 20, { width: 499 });

        const hist = reportData.historicalComparison as any;
        doc.fillColor('#111827').font('Helvetica-Bold').fontSize(9).text('LONGITUDINAL TREND:', 48, currentY + 34);
        doc.font('Helvetica').fontSize(8.5).fillColor('#4B5563');
        doc.text(hist?.trend || 'Initial screening session', 170, currentY + 34, { width: 375 });

        currentY += 60;

        // ---------------------------------------------------------------------
        // Recommended Next Action
        // ---------------------------------------------------------------------
        doc.fillColor('#111827').font('Helvetica-Bold').fontSize(10).text('RECOMMENDED NEXT ACTION', 36, currentY);
        currentY += 13;
        doc.font('Helvetica').fontSize(8.5).fillColor('#374151')
          .text(reportData.recommendedAction, 36, currentY, { width: 523 });

        currentY += 35;

        // ---------------------------------------------------------------------
        // Mandatory Clinical Disclaimer
        // ---------------------------------------------------------------------
        doc.rect(36, currentY, 523, 40).fill('#FFFBEB'); // Light amber
        doc.fillColor('#92400E').font('Helvetica-Bold').fontSize(7.5)
          .text('SAFETY & CLINICAL LIMITATION DISCLAIMER', 44, currentY + 6);
        doc.font('Helvetica').fontSize(7).fillColor('#78350F')
          .text(reportData.clinicalDisclaimer, 44, currentY + 16, { width: 507 });

        currentY += 50;

        // ---------------------------------------------------------------------
        // Veterinarian Notes & Signature Area (For In-Person Exam)
        // ---------------------------------------------------------------------
        doc.rect(36, currentY, 523, 75).strokeColor('#9CA3AF').dash(3, { space: 3 }).stroke();
        doc.undash();

        doc.fillColor('#4B5563').font('Helvetica-Bold').fontSize(8.5)
          .text('ATTENDING VETERINARIAN CLINICAL NOTES & SIGNATURE', 48, currentY + 8);
        doc.font('Helvetica').fontSize(7.5).fillColor('#9CA3AF')
          .text('Physical Exam Findings / Confirmatory PCR / Treatment Plan:', 48, currentY + 20);

        doc.text('Veterinarian Signature: ___________________________    Date: ____________    License #: ____________', 48, currentY + 58);

        // Footer
        doc.fontSize(7).fillColor('#9CA3AF').text(
          'VetVision AI Platform — Automated Screening Document. Confidential medical support file.',
          36,
          790,
          { align: 'center', width: 523 }
        );

        doc.end();
      } catch (err) {
        reject(err);
      }
    });
  }
}

export const screeningReportService = new ScreeningReportService();
